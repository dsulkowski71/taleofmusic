import { gradualIndexing, releaseColumnReady } from "@/server/seo/index-release";
import {
  and,
  asc,
  count,
  countDistinct,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { evaluateArtistPage } from "@/features/artists/seo";
import { AppError } from "@/lib/errors";
import { normalizeName } from "@/lib/text/normalize";
import { slugify, slugSchema } from "@/lib/validation/common";
import {
  aliases,
  artists,
  djSetArtists,
  djSets,
  entities,
  slugRedirects,
  trackArtists,
  tracklistEntries,
  tracks,
} from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { addAlias, createEntity, queueMatchCandidates } from "@/server/entities/registry";
import { resolveEntity, type ResolutionCandidate } from "@/server/entities/resolution";
import { uniqueSlug } from "@/server/catalog/slugs";

/* ---------- Resolution ---------- */

/** Artists that could be meant by `name`: exact normalised name/alias, or sharing its first word. */
export async function artistCandidates(
  db: DbExecutor,
  name: string,
): Promise<ResolutionCandidate[]> {
  const normalized = normalizeName(name);
  if (!normalized) return [];
  const firstWord = normalized.split(" ")[0] ?? normalized;
  const aliasMatches = db
    .select({ id: aliases.entityId })
    .from(aliases)
    .where(eq(aliases.nameNormalized, normalized));
  const rows = await db
    .select({ id: artists.id, name: artists.name })
    .from(artists)
    .innerJoin(entities, eq(entities.id, artists.id))
    .where(
      and(
        isNull(entities.mergedIntoId),
        or(
          eq(artists.nameNormalized, normalized),
          sql`${artists.nameNormalized} LIKE ${`${firstWord}%`}`,
          inArray(artists.id, aliasMatches),
        ),
      ),
    )
    .limit(50);
  if (rows.length === 0) return [];
  const aliasRows = await db
    .select({ entityId: aliases.entityId, name: aliases.name })
    .from(aliases)
    .where(
      inArray(
        aliases.entityId,
        rows.map((row) => row.id),
      ),
    );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    aliases: aliasRows.filter((a) => a.entityId === row.id).map((a) => a.name),
  }));
}

/** True when the exact (normalised) name or alias exists — used to keep known multi-name artists whole. */
export async function knownArtistNames(
  db: DbExecutor,
  names: readonly string[],
): Promise<Set<string>> {
  const normalized = [...new Set(names.map(normalizeName).filter(Boolean))];
  if (normalized.length === 0) return new Set();
  const byName = await db
    .select({ n: artists.nameNormalized })
    .from(artists)
    .where(inArray(artists.nameNormalized, normalized));
  const byAlias = await db
    .select({ n: aliases.nameNormalized })
    .from(aliases)
    .innerJoin(entities, and(eq(entities.id, aliases.entityId), eq(entities.kind, "artist")))
    .where(inArray(aliases.nameNormalized, normalized));
  return new Set([...byName, ...byAlias].map((row) => row.n));
}

export type ResolvedArtist = { artistId: string; created: boolean; needsReview: boolean };

/**
 * Links a name to an artist. An exact unique name or alias links; a similar name creates a new
 * draft artist AND a review item. Nothing is merged automatically.
 */
export async function resolveArtistName(db: DbExecutor, name: string): Promise<ResolvedArtist> {
  const trimmed = name.trim();
  if (!normalizeName(trimmed)) throw new AppError("VALIDATION_ERROR", "Artist name is empty.");
  const result = resolveEntity(trimmed, await artistCandidates(db, trimmed));
  if (result.decision === "link")
    return { artistId: result.entityId, created: false, needsReview: false };

  const id = await createEntity(db, "artist");
  await db.insert(artists).values({
    id,
    name: trimmed.slice(0, 200),
    nameNormalized: normalizeName(trimmed).slice(0, 200),
    slug: await uniqueSlug(db, "artist", slugify(trimmed)),
  });
  if (result.decision === "review") {
    await queueMatchCandidates(db, {
      kind: "artist",
      subjectId: id,
      suggestions: result.suggestions,
    });
  }
  return { artistId: id, created: true, needsReview: result.decision === "review" };
}

/* ---------- Aliases ---------- */

/** Adds an alias after checking it doesn't already name ANOTHER artist (that would be a merge, not an alias). */
export async function addArtistAlias(
  db: DbExecutor,
  artistId: string,
  name: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const normalized = normalizeName(name);
  if (!normalized) return { ok: false, message: "Type the alternative name." };
  if (name.trim().length > 200) return { ok: false, message: "Use at most 200 characters." };
  const [own] = await db
    .select({ n: artists.nameNormalized })
    .from(artists)
    .where(eq(artists.id, artistId));
  if (!own) return { ok: false, message: "This artist no longer exists." };
  if (own.n === normalized) return { ok: false, message: "That is already the artist's name." };

  const [otherByName] = await db
    .select({ name: artists.name })
    .from(artists)
    .innerJoin(entities, eq(entities.id, artists.id))
    .where(and(eq(artists.nameNormalized, normalized), isNull(entities.mergedIntoId)));
  const [otherByAlias] = await db
    .select({ entityId: aliases.entityId })
    .from(aliases)
    .innerJoin(entities, and(eq(entities.id, aliases.entityId), eq(entities.kind, "artist")))
    .where(eq(aliases.nameNormalized, normalized));
  if (otherByName || (otherByAlias && otherByAlias.entityId !== artistId)) {
    return {
      ok: false,
      message: `Another artist already uses this name${otherByName ? ` (${otherByName.name})` : ""}. If they are the same, merge them in the review queue.`,
    };
  }
  await addAlias(db, { entityId: artistId, name, type: "alternate_name", source: "editor" });
  return { ok: true };
}

export async function removeArtistAlias(
  db: DbExecutor,
  artistId: string,
  aliasId: string,
): Promise<void> {
  await db.delete(aliases).where(and(eq(aliases.id, aliasId), eq(aliases.entityId, artistId)));
}

/* ---------- Publication ---------- */

const PUBLISHED = eq(djSets.visibility, "published");

/** Recomputes an artist's visibility and indexability from published sets. */
export async function refreshArtistPublication(db: DbExecutor, artistId: string) {
  const [entity] = await db
    .select({ mergedIntoId: entities.mergedIntoId, name: artists.name })
    .from(entities)
    .innerJoin(artists, eq(artists.id, entities.id))
    .where(eq(entities.id, artistId));
  if (!entity) return null;
  const [sets] = await db
    .select({
      published: countDistinct(djSets.id),
      indexable:
        sql<number>`count(distinct ${djSets.id}) filter (where ${djSets.indexable})`.mapWith(
          Number,
        ),
    })
    .from(djSetArtists)
    .innerJoin(djSets, eq(djSets.id, djSetArtists.djSetId))
    .where(and(eq(djSetArtists.artistId, artistId), PUBLISHED));
  const [plays] = await db
    .select({ n: count() })
    .from(trackArtists)
    .innerJoin(tracklistEntries, eq(tracklistEntries.trackId, trackArtists.trackId))
    .innerJoin(djSets, eq(djSets.id, tracklistEntries.djSetId))
    .where(
      and(
        eq(trackArtists.artistId, artistId),
        ne(tracklistEntries.identification, "unidentified"),
        PUBLISHED,
      ),
    );

  const [indexedPlays] = await db
    .select({ n: count() })
    .from(trackArtists)
    .innerJoin(tracklistEntries, eq(tracklistEntries.trackId, trackArtists.trackId))
    .innerJoin(djSets, eq(djSets.id, tracklistEntries.djSetId))
    .where(
      and(
        eq(trackArtists.artistId, artistId),
        ne(tracklistEntries.identification, "unidentified"),
        PUBLISHED,
        gradualIndexing()
          ? (await releaseColumnReady(db))
            ? isNotNull(djSets.indexReleasedAt)
            : sql`false`
          : undefined,
      ),
    );

  const result = evaluateArtistPage({
    isMerged: Boolean(entity.mergedIntoId),
    name: entity.name,
    publishedSets: sets?.published ?? 0,
    indexableSets: sets?.indexable ?? 0,
    trackAppearances: plays?.n ?? 0,
    indexedTrackAppearances: indexedPlays?.n ?? 0,
  });
  await db
    .update(artists)
    .set({ visibility: result.visibility, indexable: result.indexable })
    .where(eq(artists.id, artistId));
  return result;
}

/* ---------- Public pages ---------- */

export type PublicArtist = {
  id: string;
  slug: string;
  name: string;
  indexable: boolean;
  aliases: string[];
  sets: {
    slug: string;
    displayTitle: string;
    performedOn: string | null;
    publishedAt: Date | null;
  }[];
  tracks: { slug: string; title: string; version: string | null; role: string; plays: number }[];
};

export type PublicArtistLookup =
  | { kind: "found"; artist: PublicArtist }
  | { kind: "redirect"; slug: string }
  | { kind: "not_found" };

async function finalArtistSlug(db: DbExecutor, entityId: string): Promise<string | null> {
  let current = entityId;
  for (let hop = 0; hop < 5; hop += 1) {
    const [row] = await db
      .select({ mergedIntoId: entities.mergedIntoId })
      .from(entities)
      .where(eq(entities.id, current));
    if (!row?.mergedIntoId) break;
    current = row.mergedIntoId;
  }
  const [artist] = await db
    .select({ slug: artists.slug })
    .from(artists)
    .where(and(eq(artists.id, current), eq(artists.visibility, "published")));
  return artist?.slug ?? null;
}

export async function getPublicArtistBySlug(
  db: DbExecutor,
  slug: string,
): Promise<PublicArtistLookup> {
  if (!slugSchema.safeParse(slug).success) return { kind: "not_found" };
  const [row] = await db
    .select({ artist: artists, mergedIntoId: entities.mergedIntoId })
    .from(artists)
    .innerJoin(entities, eq(entities.id, artists.id))
    .where(eq(artists.slug, slug));

  if (!row) {
    const [redirect] = await db
      .select({ entityId: slugRedirects.entityId })
      .from(slugRedirects)
      .where(and(eq(slugRedirects.kind, "artist"), eq(slugRedirects.oldSlug, slug)));
    const target = redirect ? await finalArtistSlug(db, redirect.entityId) : null;
    return target && target !== slug ? { kind: "redirect", slug: target } : { kind: "not_found" };
  }
  if (row.mergedIntoId) {
    const target = await finalArtistSlug(db, row.artist.id);
    return target ? { kind: "redirect", slug: target } : { kind: "not_found" };
  }
  if (row.artist.visibility !== "published") return { kind: "not_found" };

  const id = row.artist.id;
  const aliasRows = await db
    .select({ name: aliases.name })
    .from(aliases)
    .where(eq(aliases.entityId, id))
    .orderBy(asc(aliases.name));
  const sets = await db
    .select({
      slug: djSets.slug,
      displayTitle: djSets.displayTitle,
      performedOn: djSets.performedOn,
      publishedAt: djSets.publishedAt,
    })
    .from(djSetArtists)
    .innerJoin(djSets, eq(djSets.id, djSetArtists.djSetId))
    .where(and(eq(djSetArtists.artistId, id), PUBLISHED))
    .orderBy(desc(djSets.publishedAt));
  const trackRows = await db
    .select({
      slug: tracks.slug,
      title: tracks.title,
      version: tracks.version,
      role: trackArtists.role,
      plays:
        sql<number>`count(${tracklistEntries.id}) filter (where ${djSets.visibility} = 'published' and ${tracklistEntries.identification} = 'identified')`.mapWith(
          Number,
        ),
    })
    .from(trackArtists)
    .innerJoin(tracks, eq(tracks.id, trackArtists.trackId))
    .leftJoin(tracklistEntries, eq(tracklistEntries.trackId, tracks.id))
    .leftJoin(djSets, eq(djSets.id, tracklistEntries.djSetId))
    .where(and(eq(trackArtists.artistId, id), eq(tracks.visibility, "published")))
    .groupBy(tracks.id, trackArtists.role)
    .orderBy(asc(tracks.title));

  return {
    kind: "found",
    artist: {
      id,
      slug: row.artist.slug,
      name: row.artist.name,
      indexable: row.artist.indexable,
      aliases: aliasRows.map((a) => a.name),
      sets,
      tracks: trackRows.filter((t) => t.plays > 0),
    },
  };
}

export type ArtistListItem = { slug: string; name: string; sets: number; plays: number };

/**
 * Public artist list: DJs with the most sets first, then producers by how often their tracks
 * were played (alphabetical order put numbers and odd names on top).
 */
export async function listPublicArtists(
  db: DbExecutor,
  limit = 200,
  offset = 0,
): Promise<ArtistListItem[]> {
  const { rows } = await db.execute<{
    slug: string;
    name: string;
    sets: number;
    plays: number;
  }>(sql`
    SELECT a.slug, a.name,
      (SELECT COUNT(DISTINCT s.id)::int FROM dj_set_artists dsa
        JOIN dj_sets s ON s.id = dsa.dj_set_id AND s.visibility = 'published'
        WHERE dsa.artist_id = a.id) AS sets,
      (SELECT COUNT(*)::int FROM track_artists ta
        JOIN tracklist_entries e ON e.track_id = ta.track_id AND e.identification <> 'unidentified'
        JOIN dj_sets s ON s.id = e.dj_set_id AND s.visibility = 'published'
        WHERE ta.artist_id = a.id) AS plays
    FROM artists a
    WHERE a.visibility = 'published'
    ORDER BY sets DESC, plays DESC, a.name_normalized ASC, a.id ASC
    LIMIT ${limit} OFFSET ${offset}`);
  return rows.map((r) => ({ ...r, sets: Number(r.sets), plays: Number(r.plays) }));
}

export async function listIndexableArtists(
  db: DbExecutor,
): Promise<{ slug: string; updatedAt: Date }[]> {
  return db
    .select({ slug: artists.slug, updatedAt: artists.updatedAt })
    .from(artists)
    .where(and(eq(artists.visibility, "published"), eq(artists.indexable, true)))
    .limit(500_000);
}

/* ---------- Admin ---------- */

export type AdminArtist = {
  id: string;
  name: string;
  slug: string;
  visibility: string;
  indexable: boolean;
  mergedIntoId: string | null;
  aliases: { id: string; name: string }[];
  pendingReviews: number;
};

export async function getArtistForAdmin(
  db: DbExecutor,
  artistId: string,
): Promise<AdminArtist | null> {
  const [row] = await db
    .select({ artist: artists, mergedIntoId: entities.mergedIntoId })
    .from(artists)
    .innerJoin(entities, eq(entities.id, artists.id))
    .where(eq(artists.id, artistId));
  if (!row) return null;
  const aliasRows = await db
    .select({ id: aliases.id, name: aliases.name })
    .from(aliases)
    .where(eq(aliases.entityId, artistId))
    .orderBy(asc(aliases.name));
  const { pendingReviewCount } = await import("@/server/catalog/review");
  return {
    id: row.artist.id,
    name: row.artist.name,
    slug: row.artist.slug,
    visibility: row.artist.visibility,
    indexable: row.artist.indexable,
    mergedIntoId: row.mergedIntoId,
    aliases: aliasRows,
    pendingReviews: await pendingReviewCount(db, artistId),
  };
}

export async function listArtistsForAdmin(db: DbExecutor, limit = 300) {
  return db
    .select({
      id: artists.id,
      name: artists.name,
      visibility: artists.visibility,
      indexable: artists.indexable,
      mergedIntoId: entities.mergedIntoId,
    })
    .from(artists)
    .innerJoin(entities, eq(entities.id, artists.id))
    .orderBy(asc(artists.nameNormalized))
    .limit(limit);
}
