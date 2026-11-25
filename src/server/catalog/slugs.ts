import { eq, or, sql } from "drizzle-orm";
import { AppError } from "@/lib/errors";
import { RESERVED_SLUGS } from "@/lib/validation/common";
import { artists, djSets, events, festivals, tracks, venues } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

export type SlugKind = "set" | "artist" | "track" | "festival" | "event" | "venue";

async function takenSlugs(db: DbExecutor, kind: SlugKind, root: string): Promise<Set<string>> {
  const pattern = `${root}-%`;
  let rows: { slug: string }[];
  switch (kind) {
    case "set":
      rows = await db
        .select({ slug: djSets.slug })
        .from(djSets)
        .where(or(eq(djSets.slug, root), sql`${djSets.slug} LIKE ${pattern}`));
      break;
    case "artist":
      rows = await db
        .select({ slug: artists.slug })
        .from(artists)
        .where(or(eq(artists.slug, root), sql`${artists.slug} LIKE ${pattern}`));
      break;
    case "track":
      rows = await db
        .select({ slug: tracks.slug })
        .from(tracks)
        .where(or(eq(tracks.slug, root), sql`${tracks.slug} LIKE ${pattern}`));
      break;
    case "festival":
      rows = await db
        .select({ slug: festivals.slug })
        .from(festivals)
        .where(or(eq(festivals.slug, root), sql`${festivals.slug} LIKE ${pattern}`));
      break;
    case "event":
      rows = await db
        .select({ slug: events.slug })
        .from(events)
        .where(or(eq(events.slug, root), sql`${events.slug} LIKE ${pattern}`));
      break;
    case "venue":
      rows = await db
        .select({ slug: venues.slug })
        .from(venues)
        .where(or(eq(venues.slug, root), sql`${venues.slug} LIKE ${pattern}`));
      break;
  }
  return new Set(rows.map((row) => row.slug));
}

/** Finds a free slug: "base", then "base-2", "base-3"… Reserved words get a suffix. */
export async function uniqueSlug(db: DbExecutor, kind: SlugKind, base: string): Promise<string> {
  const cleaned = (base || "untitled").slice(0, 150).replace(/-+$/, "") || "untitled";
  const root = RESERVED_SLUGS.has(cleaned) ? `${cleaned}-${kind}` : cleaned;
  const taken = await takenSlugs(db, kind, root);
  if (!taken.has(root)) return root;
  for (let n = 2; n < 10_000; n += 1) {
    const candidate = `${root}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  throw new AppError("CONFLICT", "Could not find a free address for this record.");
}
