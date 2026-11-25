import { and, asc, count, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  checkMediaLink,
  MEDIA_PLATFORMS,
  type MediaPlatform,
} from "@/features/tracks/media-links";
import {
  djSets,
  tracklistEntries,
  trackMediaLinks,
  tracks,
  users,
} from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

type Fail = { ok: false; message: string; field?: string };
export const MEDIA_LINKS_PER_HOUR = 20;

const inputSchema = z.object({
  setId: z.uuid(),
  position: z.coerce.number().int().min(1).max(1000),
  url: z.string().max(2048),
});

/**
 * A member adds a link to where a verified track in a published set can be heard or bought.
 * It stays hidden until a moderator accepts it.
 */
export async function submitMediaLink(
  db: DbExecutor,
  user: { id: string },
  input: unknown,
): Promise<{ ok: true } | Fail> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Choose a track and paste a link." };
  const link = checkMediaLink(parsed.data.url);
  if (!link.ok) return { ok: false, field: "url", message: link.message };

  const [recent] = await db
    .select({ n: count() })
    .from(trackMediaLinks)
    .where(
      and(
        eq(trackMediaLinks.userId, user.id),
        gt(trackMediaLinks.createdAt, sql`now() - interval '1 hour'`),
      ),
    );
  if ((recent?.n ?? 0) >= MEDIA_LINKS_PER_HOUR) {
    return { ok: false, message: "You've added a lot of links in the last hour. Try again later." };
  }

  const [entry] = await db
    .select({ trackId: tracklistEntries.trackId, identification: tracklistEntries.identification })
    .from(tracklistEntries)
    .innerJoin(djSets, eq(djSets.id, tracklistEntries.djSetId))
    .where(
      and(
        eq(tracklistEntries.djSetId, parsed.data.setId),
        eq(tracklistEntries.position, parsed.data.position),
        eq(djSets.visibility, "published"),
      ),
    );
  if (!entry?.trackId || entry.identification !== "identified") {
    return { ok: false, message: "Links can be added to verified tracks only." };
  }
  const inserted = await db
    .insert(trackMediaLinks)
    .values({
      trackId: entry.trackId,
      platform: link.platform,
      url: link.url,
      djSetId: parsed.data.setId,
      userId: user.id,
    })
    .onConflictDoNothing()
    .returning({ id: trackMediaLinks.id });
  if (inserted.length === 0) {
    return { ok: false, field: "url", message: "This link was already added for the track." };
  }
  return { ok: true };
}

export type PendingMediaLink = {
  id: string;
  platform: MediaPlatform;
  url: string;
  track: { slug: string; title: string; version: string | null };
  set: { slug: string; title: string } | null;
  submitter: string | null;
  createdAt: Date;
};

/** Links waiting for a decision, oldest first. */
export async function listPendingMediaLinks(db: DbExecutor, limit = 100) {
  const rows = await db
    .select({
      id: trackMediaLinks.id,
      platform: trackMediaLinks.platform,
      url: trackMediaLinks.url,
      trackSlug: tracks.slug,
      trackTitle: tracks.title,
      trackVersion: tracks.version,
      setSlug: djSets.slug,
      setTitle: djSets.displayTitle,
      submitter: users.displayName,
      createdAt: trackMediaLinks.createdAt,
    })
    .from(trackMediaLinks)
    .innerJoin(tracks, eq(tracks.id, trackMediaLinks.trackId))
    .leftJoin(djSets, eq(djSets.id, trackMediaLinks.djSetId))
    .leftJoin(users, eq(users.id, trackMediaLinks.userId))
    .where(eq(trackMediaLinks.status, "pending"))
    .orderBy(asc(trackMediaLinks.createdAt), asc(trackMediaLinks.id))
    .limit(limit);
  return rows.map(
    (r): PendingMediaLink => ({
      id: r.id,
      platform: r.platform,
      url: r.url,
      track: { slug: r.trackSlug, title: r.trackTitle, version: r.trackVersion },
      set: r.setSlug && r.setTitle ? { slug: r.setSlug, title: r.setTitle } : null,
      submitter: r.submitter,
      createdAt: r.createdAt,
    }),
  );
}

export async function pendingMediaLinkCount(db: DbExecutor): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(trackMediaLinks)
    .where(eq(trackMediaLinks.status, "pending"));
  return row?.n ?? 0;
}

/** Accept or reject a pending link. Returns the link for the audit log. */
export async function decideMediaLink(
  db: DbExecutor,
  id: string,
  decision: "accepted" | "rejected",
): Promise<{ ok: true; url: string; trackId: string } | Fail> {
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "Link not found." };
  const [updated] = await db
    .update(trackMediaLinks)
    .set({ status: decision, decidedAt: new Date() })
    .where(and(eq(trackMediaLinks.id, id), eq(trackMediaLinks.status, "pending")))
    .returning({ url: trackMediaLinks.url, trackId: trackMediaLinks.trackId });
  if (!updated) return { ok: false, message: "This link was already decided." };
  return { ok: true, ...updated };
}

export type AcceptedMediaLink = { platform: MediaPlatform; url: string };

/** Accepted links per track slug, in a fixed platform order. */
export async function acceptedLinksBySlug(
  db: DbExecutor,
  slugs: string[],
): Promise<Record<string, AcceptedMediaLink[]>> {
  const unique = [...new Set(slugs)].filter(Boolean);
  if (unique.length === 0) return {};
  const rows = await db
    .select({ slug: tracks.slug, platform: trackMediaLinks.platform, url: trackMediaLinks.url })
    .from(trackMediaLinks)
    .innerJoin(tracks, eq(tracks.id, trackMediaLinks.trackId))
    .where(and(eq(trackMediaLinks.status, "accepted"), inArray(tracks.slug, unique)))
    .orderBy(desc(trackMediaLinks.decidedAt));
  const result: Record<string, AcceptedMediaLink[]> = {};
  for (const row of rows) {
    const list = (result[row.slug] ??= []);
    // One link per service is enough on the page.
    if (!list.some((l) => l.platform === row.platform)) list.push({ platform: row.platform, url: row.url });
  }
  for (const list of Object.values(result)) {
    list.sort((a, b) => MEDIA_PLATFORMS.indexOf(a.platform) - MEDIA_PLATFORMS.indexOf(b.platform));
  }
  return result;
}
