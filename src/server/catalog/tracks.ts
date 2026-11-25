import { and, asc, countDistinct, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { evaluateTrackPage } from "@/features/artists/seo";
import { parseArtistCredits, parseRemixCredits, type CreditRole } from "@/features/tracks/credits";
import { normalizeName } from "@/lib/text/normalize";
import { slugify, slugSchema } from "@/lib/validation/common";
import {
  artists,
  djSets,
  entities,
  setSources,
  slugRedirects,
  trackArtists,
  tracklistEntries,
  tracks,
} from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { createEntity, queueMatchCandidates } from "@/server/entities/registry";
import { nameSimilarity } from "@/server/entities/resolution";
import { knownArtistNames, resolveArtistName } from "@/server/catalog/artists";
import { uniqueSlug } from "@/server/catalog/slugs";

const SIMILAR_TITLE = 0.85;

export type ResolvedTrack = {
  trackId: string;
  created: boolean;
  needsReview: boolean;
  artistIds: string[];
  createdArtists: number;
  artistsToReview: number;
};

/**
 * Turns a verified tracklist row into a track. The same title, version and main artists → the
 * existing track. A similar title by the same artists → a new track plus a review item.
 */
export async function resolveTrack(
  db: DbExecutor,
  input: { artist: string; title: string; version: string | null },
): Promise<ResolvedTrack> {
  const known = await knownArtistNames(db, [input.artist]);
  const credits = [
    ...parseArtistCredits(input.artist, (name) => known.has(normalizeName(name))),
    ...parseRemixCredits(input.version),
  ];

  let createdArtists = 0;
  let artistsToReview = 0;
  const resolvedCredits: { artistId: string; role: CreditRole; position: number }[] = [];
  for (const [position, credit] of credits.entries()) {
    const resolved = await resolveArtistName(db, credit.name);
    if (resolved.created) createdArtists += 1;
    if (resolved.needsReview) artistsToReview += 1;
    if (!resolvedCredits.some((c) => c.artistId === resolved.artistId && c.role === credit.role)) {
      resolvedCredits.push({ artistId: resolved.artistId, role: credit.role, position });
    }
  }
  const mainIds = [
    ...new Set(resolvedCredits.filter((c) => c.role === "main").map((c) => c.artistId)),
  ].sort();
  const titleNormalized = normalizeName(input.title).slice(0, 300);
  const versionNormalized = normalizeName(input.version ?? "");

  // Tracks by the same main artist(s): exact match → link, similar title → review.
  const byArtists =
    mainIds.length > 0
      ? await db
          .select({
            id: tracks.id,
            title: tracks.title,
            titleNormalized: tracks.titleNormalized,
            version: tracks.version,
          })
          .from(tracks)
          .innerJoin(entities, eq(entities.id, tracks.id))
          .innerJoin(
            trackArtists,
            and(eq(trackArtists.trackId, tracks.id), eq(trackArtists.role, "main")),
          )
          .where(and(inArray(trackArtists.artistId, mainIds), isNull(entities.mergedIntoId)))
      : [];
  const candidateIds = [...new Set(byArtists.map((t) => t.id))];
  const mainCredits =
    candidateIds.length > 0
      ? await db
          .select({ trackId: trackArtists.trackId, artistId: trackArtists.artistId })
          .from(trackArtists)
          .where(and(inArray(trackArtists.trackId, candidateIds), eq(trackArtists.role, "main")))
      : [];

  const suggestions: {
    id: string;
    score: number;
    reason: "exact_name" | "similar_name";
    matchedText: string;
  }[] = [];
  for (const id of candidateIds) {
    const track = byArtists.find((t) => t.id === id);
    if (!track) continue;
    const theirMain = [
      ...new Set(mainCredits.filter((c) => c.trackId === id).map((c) => c.artistId)),
    ].sort();
    const sameArtists =
      theirMain.length === mainIds.length && theirMain.every((a, i) => a === mainIds[i]);
    const sameVersion = normalizeName(track.version ?? "") === versionNormalized;
    if (sameArtists && sameVersion && track.titleNormalized === titleNormalized) {
      return {
        trackId: id,
        created: false,
        needsReview: false,
        artistIds: resolvedCredits.map((c) => c.artistId),
        createdArtists,
        artistsToReview,
      };
    }
    const score = nameSimilarity(track.title, input.title);
    if (sameVersion && score >= SIMILAR_TITLE) {
      suggestions.push({
        id,
        score: Math.round(score * 1000) / 1000,
        reason: "similar_name",
        matchedText: track.title,
      });
    }
  }

  const id = await createEntity(db, "track");
  const label = [input.artist, input.title, input.version].filter(Boolean).join(" ");
  await db.insert(tracks).values({
    id,
    title: input.title.trim().slice(0, 300),
    titleNormalized,
    version: input.version?.trim() ? input.version.trim().slice(0, 200) : null,
    slug: await uniqueSlug(db, "track", slugify(label)),
  });
  if (resolvedCredits.length > 0) {
    await db.insert(trackArtists).values(resolvedCredits.map((c) => ({ trackId: id, ...c })));
  }
  if (suggestions.length > 0) {
    await queueMatchCandidates(db, { kind: "track", subjectId: id, suggestions });
  }
  return {
    trackId: id,
    created: true,
    needsReview: suggestions.length > 0,
    artistIds: resolvedCredits.map((c) => c.artistId),
    createdArtists,
    artistsToReview,
  };
}

/** Recomputes a track's visibility and indexability from published sets. */
export async function refreshTrackPublication(db: DbExecutor, trackId: string) {
  const [entity] = await db
    .select({ mergedIntoId: entities.mergedIntoId })
    .from(entities)
    .where(eq(entities.id, trackId));
  if (!entity) return null;
  const [row] = await db
    .select({ sets: countDistinct(djSets.id) })
    .from(tracklistEntries)
    .innerJoin(djSets, eq(djSets.id, tracklistEntries.djSetId))
    .where(
      and(
        eq(tracklistEntries.trackId, trackId),
        ne(tracklistEntries.identification, "unidentified"),
        eq(djSets.visibility, "published"),
      ),
    );
  const result = evaluateTrackPage({
    isMerged: Boolean(entity.mergedIntoId),
    publishedSets: row?.sets ?? 0,
  });
  await db
    .update(tracks)
    .set({ visibility: result.visibility, indexable: result.indexable })
    .where(eq(tracks.id, trackId));
  return result;
}

/* ---------- Public pages ---------- */

export type PublicTrack = {
  id: string;
  slug: string;
  title: string;
  version: string | null;
  indexable: boolean;
  credits: { name: string; slug: string; role: CreditRole; isPublic: boolean }[];
  appearances: {
    setSlug: string;
    setTitle: string;
    startSeconds: number | null;
    performedOn: string | null;
    youtubeUrl: string | null;
  }[];
  otherVersions: { slug: string; title: string; version: string | null }[];
};

export type PublicTrackLookup =
  | { kind: "found"; track: PublicTrack }
  | { kind: "redirect"; slug: string }
  | { kind: "not_found" };

async function finalTrackSlug(db: DbExecutor, entityId: string): Promise<string | null> {
  let current = entityId;
  for (let hop = 0; hop < 5; hop += 1) {
    const [row] = await db
      .select({ mergedIntoId: entities.mergedIntoId })
      .from(entities)
      .where(eq(entities.id, current));
    if (!row?.mergedIntoId) break;
    current = row.mergedIntoId;
  }
  const [track] = await db
    .select({ slug: tracks.slug })
    .from(tracks)
    .where(and(eq(tracks.id, current), eq(tracks.visibility, "published")));
  return track?.slug ?? null;
}

export async function getPublicTrackBySlug(
  db: DbExecutor,
  slug: string,
): Promise<PublicTrackLookup> {
  if (!slugSchema.safeParse(slug).success) return { kind: "not_found" };
  const [row] = await db
    .select({ track: tracks, mergedIntoId: entities.mergedIntoId })
    .from(tracks)
    .innerJoin(entities, eq(entities.id, tracks.id))
    .where(eq(tracks.slug, slug));
  if (!row) {
    const [redirect] = await db
      .select({ entityId: slugRedirects.entityId })
      .from(slugRedirects)
      .where(and(eq(slugRedirects.kind, "track"), eq(slugRedirects.oldSlug, slug)));
    const target = redirect ? await finalTrackSlug(db, redirect.entityId) : null;
    return target && target !== slug ? { kind: "redirect", slug: target } : { kind: "not_found" };
  }
  if (row.mergedIntoId) {
    const target = await finalTrackSlug(db, row.track.id);
    return target ? { kind: "redirect", slug: target } : { kind: "not_found" };
  }
  if (row.track.visibility !== "published") return { kind: "not_found" };
  const id = row.track.id;

  const credits = await db
    .select({
      name: artists.name,
      slug: artists.slug,
      role: trackArtists.role,
      visibility: artists.visibility,
    })
    .from(trackArtists)
    .innerJoin(artists, eq(artists.id, trackArtists.artistId))
    .where(eq(trackArtists.trackId, id))
    .orderBy(asc(trackArtists.position));

  const appearanceRows = await db
    .select({
      setId: djSets.id,
      setSlug: djSets.slug,
      setTitle: djSets.displayTitle,
      startSeconds: tracklistEntries.startSeconds,
      performedOn: djSets.performedOn,
    })
    .from(tracklistEntries)
    .innerJoin(djSets, eq(djSets.id, tracklistEntries.djSetId))
    .where(
      and(
        eq(tracklistEntries.trackId, id),
        ne(tracklistEntries.identification, "unidentified"),
        eq(djSets.visibility, "published"),
      ),
    )
    .orderBy(desc(djSets.publishedAt));
  const setIds = [...new Set(appearanceRows.map((a) => a.setId))];
  const youtubeSources =
    setIds.length > 0
      ? await db
          .select({ djSetId: setSources.djSetId, url: setSources.url })
          .from(setSources)
          .where(and(inArray(setSources.djSetId, setIds), eq(setSources.platform, "youtube")))
      : [];

  const mainIds = (
    await db
      .select({ artistId: trackArtists.artistId })
      .from(trackArtists)
      .where(and(eq(trackArtists.trackId, id), eq(trackArtists.role, "main")))
  ).map((r) => r.artistId);
  const otherVersions =
    mainIds.length > 0
      ? await db
          .selectDistinct({ slug: tracks.slug, title: tracks.title, version: tracks.version })
          .from(tracks)
          .innerJoin(
            trackArtists,
            and(eq(trackArtists.trackId, tracks.id), eq(trackArtists.role, "main")),
          )
          .where(
            and(
              eq(tracks.titleNormalized, row.track.titleNormalized),
              ne(tracks.id, id),
              eq(tracks.visibility, "published"),
              inArray(trackArtists.artistId, mainIds),
            ),
          )
          .limit(20)
      : [];

  return {
    kind: "found",
    track: {
      id,
      slug: row.track.slug,
      title: row.track.title,
      version: row.track.version,
      indexable: row.track.indexable,
      credits: credits.map((c) => ({
        name: c.name,
        slug: c.slug,
        role: c.role,
        isPublic: c.visibility === "published",
      })),
      appearances: appearanceRows.map((a) => ({
        setSlug: a.setSlug,
        setTitle: a.setTitle,
        startSeconds: a.startSeconds,
        performedOn: a.performedOn,
        youtubeUrl: youtubeSources.find((s) => s.djSetId === a.setId)?.url ?? null,
      })),
      otherVersions,
    },
  };
}

export type TrackListItem = {
  slug: string;
  title: string;
  version: string | null;
  artists: string;
  plays: number;
};

export async function listPublicTracks(
  db: DbExecutor,
  limit = 200,
  offset = 0,
): Promise<TrackListItem[]> {
  const rows = await db
    .select({
      id: tracks.id,
      slug: tracks.slug,
      title: tracks.title,
      version: tracks.version,
      plays:
        sql<number>`count(distinct ${djSets.id}) filter (where ${djSets.visibility} = 'published' and ${tracklistEntries.identification} <> 'unidentified')`.mapWith(
          Number,
        ),
    })
    .from(tracks)
    .leftJoin(tracklistEntries, eq(tracklistEntries.trackId, tracks.id))
    .leftJoin(djSets, eq(djSets.id, tracklistEntries.djSetId))
    .where(eq(tracks.visibility, "published"))
    .groupBy(tracks.id)
    .orderBy(asc(tracks.titleNormalized), asc(tracks.id))
    .limit(limit)
    .offset(offset);
  if (rows.length === 0) return [];
  const credits = await db
    .select({ trackId: trackArtists.trackId, name: artists.name })
    .from(trackArtists)
    .innerJoin(artists, eq(artists.id, trackArtists.artistId))
    .where(
      and(
        inArray(
          trackArtists.trackId,
          rows.map((r) => r.id),
        ),
        eq(trackArtists.role, "main"),
      ),
    )
    .orderBy(asc(trackArtists.position));
  return rows.map((row) => ({
    slug: row.slug,
    title: row.title,
    version: row.version,
    plays: row.plays,
    artists: credits
      .filter((c) => c.trackId === row.id)
      .map((c) => c.name)
      .join(", "),
  }));
}

export async function listIndexableTracks(
  db: DbExecutor,
): Promise<{ slug: string; updatedAt: Date }[]> {
  return db
    .select({ slug: tracks.slug, updatedAt: tracks.updatedAt })
    .from(tracks)
    .where(and(eq(tracks.visibility, "published"), eq(tracks.indexable, true)))
    .limit(45_000);
}
