import { and, eq, inArray, or } from "drizzle-orm";
import { normalizeName } from "@/lib/text/normalize";
import {
  aliases,
  artists,
  djSetArtists,
  matchCandidates,
  trackArtists,
  tracklistEntries,
  tracks,
} from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { addAlias, mergeEntities } from "@/server/entities/registry";
import { refreshArtistPublication } from "@/server/catalog/artists";
import { closeOtherReviews, redirectSlugs } from "@/server/catalog/merge-helpers";
import {
  mergeEvent,
  mergeFestival,
  mergeVenue,
  occasionNamesOf,
  type OccasionKind,
} from "@/server/catalog/occasion-review";
import { refreshTrackPublication } from "@/server/catalog/tracks";

/**
 * Review queue for possible duplicates (artists, tracks, festivals, events and venues). Merging is always a person's
 * explicit decision here — the importer and the editor only ever add items to this queue.
 */

export const REVIEW_KINDS = ["artist", "track", "festival", "event", "venue"] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];

export type ReviewItem = {
  id: string;
  kind: ReviewKind;
  score: number;
  reason: string | null;
  /** The newer record that may be a duplicate. */
  subject: { id: string; name: string; slug: string };
  /** The existing record it may duplicate. */
  candidate: { id: string; name: string; slug: string };
};

async function namesOf(db: DbExecutor, kind: ReviewKind, ids: string[]) {
  if (ids.length === 0) return new Map<string, { name: string; slug: string }>();
  if (kind !== "artist" && kind !== "track") return occasionNamesOf(db, kind as OccasionKind, ids);
  const rows =
    kind === "artist"
      ? await db
          .select({ id: artists.id, name: artists.name, slug: artists.slug })
          .from(artists)
          .where(inArray(artists.id, ids))
      : await db
          .select({ id: tracks.id, name: tracks.title, slug: tracks.slug, version: tracks.version })
          .from(tracks)
          .where(inArray(tracks.id, ids))
          .then((list) =>
            list.map((t) => ({ ...t, name: t.version ? `${t.name} (${t.version})` : t.name })),
          );
  return new Map(rows.map((row) => [row.id, { name: row.name, slug: row.slug }]));
}

export const REVIEW_PAGE_SIZE = 50;

export type ReviewListOptions = {
  /** Matches either name, ignoring case and accents. */
  q?: string;
  kind?: ReviewKind;
  page?: number;
};

/**
 * Open review items, oldest first, with search, kind filter and pages. Names live in a
 * different table per kind, so the filter runs after names are resolved (bounded scan).
 */
export async function listPendingReviews(
  db: DbExecutor,
  options: ReviewListOptions = {},
): Promise<ReviewItem[] & { hasMore: boolean }> {
  const kinds = options.kind ? [options.kind] : [...REVIEW_KINDS];
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const query = normalizeName(options.q ?? "");
  const rows = await db
    .select()
    .from(matchCandidates)
    .where(and(eq(matchCandidates.status, "pending"), inArray(matchCandidates.kind, kinds)))
    .orderBy(matchCandidates.createdAt, matchCandidates.id)
    .limit(5000);
  const items: ReviewItem[] = [];
  for (const kind of kinds) {
    const ofKind = rows.filter((r) => r.kind === kind);
    const names = await namesOf(db, kind, [
      ...new Set(ofKind.flatMap((r) => [r.subjectId, r.candidateId])),
    ]);
    for (const row of ofKind) {
      const subject = names.get(row.subjectId);
      const candidate = names.get(row.candidateId);
      if (!subject || !candidate) continue;
      if (
        query &&
        !normalizeName(subject.name).includes(query) &&
        !normalizeName(candidate.name).includes(query)
      ) {
        continue;
      }
      const evidence = row.evidence as { reason?: string } | null;
      items.push({
        id: row.id,
        kind,
        score: Number(row.score),
        reason: evidence?.reason ?? null,
        subject: { id: row.subjectId, ...subject },
        candidate: { id: row.candidateId, ...candidate },
      });
    }
  }
  const order = new Map(rows.map((r, i) => [r.id, i]));
  items.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const from = (page - 1) * REVIEW_PAGE_SIZE;
  const slice = items.slice(from, from + REVIEW_PAGE_SIZE);
  return Object.assign(slice, { hasMore: items.length > from + REVIEW_PAGE_SIZE });
}

export async function pendingReviewCount(db: DbExecutor, entityId?: string): Promise<number> {
  const rows = await db
    .select({ id: matchCandidates.id })
    .from(matchCandidates)
    .where(
      and(
        eq(matchCandidates.status, "pending"),
        entityId
          ? or(eq(matchCandidates.subjectId, entityId), eq(matchCandidates.candidateId, entityId))
          : undefined,
      ),
    );
  return rows.length;
}

/** "Different records": closes the review item without changing anything else. */
export async function rejectReview(db: DbExecutor, candidateId: string, note?: string) {
  await db
    .update(matchCandidates)
    .set({
      status: "rejected",
      reviewedAt: new Date(),
      reviewNote: note ?? "Different records (editor)",
    })
    .where(and(eq(matchCandidates.id, candidateId), eq(matchCandidates.status, "pending")));
}

async function mergeArtist(
  db: DbExecutor,
  sourceId: string,
  targetId: string,
  candidateId: string,
) {
  const [source] = await db.select().from(artists).where(eq(artists.id, sourceId));
  const [target] = await db.select().from(artists).where(eq(artists.id, targetId));
  if (!source || !target) throw new Error("Artist not found");

  // Sets: move appearances; drop duplicates where the target already performed.
  const sourceSets = await db
    .select()
    .from(djSetArtists)
    .where(eq(djSetArtists.artistId, sourceId));
  for (const row of sourceSets) {
    const [existing] = await db
      .select()
      .from(djSetArtists)
      .where(and(eq(djSetArtists.djSetId, row.djSetId), eq(djSetArtists.artistId, targetId)));
    await db
      .delete(djSetArtists)
      .where(and(eq(djSetArtists.djSetId, row.djSetId), eq(djSetArtists.artistId, sourceId)));
    if (!existing) await db.insert(djSetArtists).values({ ...row, artistId: targetId });
  }
  // Track credits: same idea.
  const sourceCredits = await db
    .select()
    .from(trackArtists)
    .where(eq(trackArtists.artistId, sourceId));
  const affectedTracks = new Set<string>();
  for (const row of sourceCredits) {
    affectedTracks.add(row.trackId);
    const [existing] = await db
      .select()
      .from(trackArtists)
      .where(
        and(
          eq(trackArtists.trackId, row.trackId),
          eq(trackArtists.artistId, targetId),
          eq(trackArtists.role, row.role),
        ),
      );
    await db
      .delete(trackArtists)
      .where(
        and(
          eq(trackArtists.trackId, row.trackId),
          eq(trackArtists.artistId, sourceId),
          eq(trackArtists.role, row.role),
        ),
      );
    if (!existing) await db.insert(trackArtists).values({ ...row, artistId: targetId });
  }
  // Names: the duplicate's name and aliases become aliases of the target.
  const sourceAliases = await db.select().from(aliases).where(eq(aliases.entityId, sourceId));
  await db.delete(aliases).where(eq(aliases.entityId, sourceId));
  for (const alias of [{ name: source.name }, ...sourceAliases]) {
    if (normalizeName(alias.name) !== target.nameNormalized) {
      await addAlias(db, {
        entityId: targetId,
        name: alias.name,
        type: "alternate_name",
        source: "merge",
      });
    }
  }
  await redirectSlugs(db, "artist", sourceId, source.slug, targetId);
  await closeOtherReviews(db, sourceId, candidateId);
  await mergeEntities(db, {
    kind: "artist",
    sourceId,
    targetId,
    reason: "Same artist (editor review)",
    matchCandidateId: candidateId,
  });
  await refreshArtistPublication(db, sourceId);
  await refreshArtistPublication(db, targetId);
  for (const trackId of affectedTracks) await refreshTrackPublication(db, trackId);
}

async function mergeTrack(db: DbExecutor, sourceId: string, targetId: string, candidateId: string) {
  const [source] = await db.select().from(tracks).where(eq(tracks.id, sourceId));
  if (!source) throw new Error("Track not found");
  const sourceArtists = await db
    .select({ artistId: trackArtists.artistId })
    .from(trackArtists)
    .where(eq(trackArtists.trackId, sourceId));

  await db
    .update(tracklistEntries)
    .set({ trackId: targetId })
    .where(eq(tracklistEntries.trackId, sourceId));
  await db.delete(trackArtists).where(eq(trackArtists.trackId, sourceId));
  const [target] = await db.select().from(tracks).where(eq(tracks.id, targetId));
  if (target && normalizeName(source.title) !== target.titleNormalized) {
    await addAlias(db, {
      entityId: targetId,
      name: source.title,
      type: "alternate_name",
      source: "merge",
    });
  }
  await redirectSlugs(db, "track", sourceId, source.slug, targetId);
  await closeOtherReviews(db, sourceId, candidateId);
  await mergeEntities(db, {
    kind: "track",
    sourceId,
    targetId,
    reason: "Same track (editor review)",
    matchCandidateId: candidateId,
  });
  await refreshTrackPublication(db, sourceId);
  await refreshTrackPublication(db, targetId);
  for (const { artistId } of sourceArtists) await refreshArtistPublication(db, artistId);
}

/**
 * "Same record": merges the newer record (subject) into the existing one (candidate).
 * Relations move, names become aliases, the old address redirects, and the decision is logged.
 */
export async function acceptReview(
  db: DbExecutor,
  candidateId: string,
): Promise<{ ok: boolean; message?: string }> {
  const [item] = await db.select().from(matchCandidates).where(eq(matchCandidates.id, candidateId));
  if (!item || item.status !== "pending")
    return { ok: false, message: "This review item is no longer open." };
  if (item.kind === "artist") await mergeArtist(db, item.subjectId, item.candidateId, item.id);
  else if (item.kind === "track") await mergeTrack(db, item.subjectId, item.candidateId, item.id);
  else if (item.kind === "festival")
    await mergeFestival(db, item.subjectId, item.candidateId, item.id);
  else if (item.kind === "event") await mergeEvent(db, item.subjectId, item.candidateId, item.id);
  else if (item.kind === "venue") await mergeVenue(db, item.subjectId, item.candidateId, item.id);
  else return { ok: false, message: "This kind of record can't be merged here yet." };
  return { ok: true };
}
