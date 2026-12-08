import { gradualIndexing, releaseColumnReady } from "@/server/seo/index-release";
import {
  and,
  asc,
  countDistinct,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  sql,
} from "drizzle-orm";
import { evaluateTrackPage } from "@/features/artists/seo";
import { cleanCreditName } from "@/features/tracks/credit-cleanup";
import { parseArtistCredits, parseRemixCredits, type CreditRole } from "@/features/tracks/credits";
import { normalizeName } from "@/lib/text/normalize";
import { slugify, slugSchema } from "@/lib/validation/common";
import { repairArtists, splitVersion, stripLabel } from "@/features/set-editor/tracklist-parser";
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
import { createEntity, mergeEntities, queueMatchCandidates } from "@/server/entities/registry";
import { nameSimilarity } from "@/server/entities/resolution";
import {
  knownArtistNames,
  refreshArtistPublication,
  resolveArtistName,
} from "@/server/catalog/artists";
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
/**
 * Finds or creates the track for a tracklist row. A remix or other version also gets its
 * original ("Drowning" for "Drowning (Avicii Remix)"), so the original's page can list every
 * version that was played.
 */
export async function resolveTrack(
  db: DbExecutor,
  input: { artist: string; title: string; version: string | null },
): Promise<ResolvedTrack> {
  const resolved = await resolveOneTrack(db, input);
  if (input.version?.trim()) {
    const original = await resolveOneTrack(db, { ...input, version: null });
    return {
      ...resolved,
      createdArtists: resolved.createdArtists + original.createdArtists,
    };
  }
  return resolved;
}

async function resolveOneTrack(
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
/**
 * The track and every other version of it: same title and at least one main artist in
 * common ("Drowning", "Drowning (Avicii Remix)", "Drowning (Tiësto Remix)").
 */
export async function trackFamily(
  db: DbExecutor,
  trackId: string,
): Promise<{ id: string; version: string | null }[]> {
  const [row] = await db
    .select({ titleNormalized: tracks.titleNormalized })
    .from(tracks)
    .where(eq(tracks.id, trackId));
  if (!row) return [];
  const mainIds = (
    await db
      .select({ artistId: trackArtists.artistId })
      .from(trackArtists)
      .where(and(eq(trackArtists.trackId, trackId), eq(trackArtists.role, "main")))
  ).map((r) => r.artistId);
  if (mainIds.length === 0) return [{ id: trackId, version: null }];
  return db
    .selectDistinct({ id: tracks.id, version: tracks.version })
    .from(tracks)
    .innerJoin(entities, eq(entities.id, tracks.id))
    .innerJoin(
      trackArtists,
      and(eq(trackArtists.trackId, tracks.id), eq(trackArtists.role, "main")),
    )
    .where(
      and(
        eq(tracks.titleNormalized, row.titleNormalized),
        inArray(trackArtists.artistId, mainIds),
        isNull(entities.mergedIntoId),
      ),
    );
}

async function publishedSetCount(
  db: DbExecutor,
  trackIds: string[],
  onlyReleased = false,
): Promise<number> {
  // Gradual opening: only sets already let into search engines count for indexing.
  const released =
    onlyReleased && gradualIndexing()
      ? (await releaseColumnReady(db))
        ? isNotNull(djSets.indexReleasedAt)
        : sql`false`
      : undefined;
  if (trackIds.length === 0) return 0;
  const [row] = await db
    .select({ sets: countDistinct(djSets.id) })
    .from(tracklistEntries)
    .innerJoin(djSets, eq(djSets.id, tracklistEntries.djSetId))
    .where(
      and(
        inArray(tracklistEntries.trackId, trackIds),
        ne(tracklistEntries.identification, "unidentified"),
        eq(djSets.visibility, "published"),
        released,
      ),
    );
  return row?.sets ?? 0;
}

/**
 * Public or hidden, indexable or not, from the published sets the track was played in.
 * The original (no version) counts the sets of all its versions, so it has a page as soon
 * as any remix or edit of it was played; refreshing a version refreshes its original too.
 */
export async function refreshTrackPublication(
  db: DbExecutor,
  trackId: string,
  options: { withOriginal?: boolean } = { withOriginal: true },
) {
  const [entity] = await db
    .select({ mergedIntoId: entities.mergedIntoId, version: tracks.version })
    .from(entities)
    .innerJoin(tracks, eq(tracks.id, entities.id))
    .where(eq(entities.id, trackId));
  if (!entity) return null;
  const isOriginal = !entity.version;
  const family = await trackFamily(db, trackId);
  const counted = isOriginal ? family.map((t) => t.id) : [trackId];
  const result = evaluateTrackPage({
    isMerged: Boolean(entity.mergedIntoId),
    publishedSets: await publishedSetCount(db, counted),
    indexableSets: await publishedSetCount(db, counted, true),
  });
  await db
    .update(tracks)
    .set({ visibility: result.visibility, indexable: result.indexable })
    .where(eq(tracks.id, trackId));
  if (!isOriginal && options.withOriginal !== false) {
    for (const original of family.filter((t) => !t.version)) {
      await refreshTrackPublication(db, original.id, { withOriginal: false });
    }
  }
  return result;
}

/**
 * For tracks saved before originals were created automatically: gives every remix or version
 * its original and refreshes which track pages are public. Safe to run more than once.
 */
export async function rebuildTrackFamilies(
  db: DbExecutor,
): Promise<{ versions: number; originalsCreated: number; rowsLinked: number }> {
  // 1. Named rows saved before every track got its own page: give them their track.
  const unlinked = await db
    .select({
      id: tracklistEntries.id,
      artist: tracklistEntries.rawArtist,
      title: tracklistEntries.rawTitle,
      version: tracklistEntries.rawVersion,
    })
    .from(tracklistEntries)
    .where(
      and(
        isNull(tracklistEntries.trackId),
        ne(tracklistEntries.identification, "unidentified"),
        isNotNull(tracklistEntries.rawArtist),
        isNotNull(tracklistEntries.rawTitle),
      ),
    );
  const touched = new Set<string>();
  let rowsLinked = 0;
  for (const row of unlinked) {
    const artist = row.artist?.replace(/^[=•*·>~+]+\s*/, "").trim();
    const title = row.title ? stripLabel(row.title) : "";
    const version = row.version ? stripLabel(row.version) : "";
    if (!artist || !title || /^id$/i.test(artist) || /^id$/i.test(title)) continue;
    const track = await resolveTrack(db, { artist, title, version: version || null });
    await db
      .update(tracklistEntries)
      .set({
        trackId: track.trackId,
        rawArtist: artist,
        rawTitle: title,
        rawVersion: version || null,
      })
      .where(eq(tracklistEntries.id, row.id));
    touched.add(track.trackId);
    rowsLinked += 1;
  }
  for (const trackId of touched) await refreshTrackPublication(db, trackId);

  // Labels left in titles of rows that already have a track ("Title [LABEL]"): clean the
  // row and move it to the track without the label (the old one then has no sets and hides).
  const labelled = await db
    .select({
      id: tracklistEntries.id,
      trackId: tracklistEntries.trackId,
      artist: tracklistEntries.rawArtist,
      title: tracklistEntries.rawTitle,
      version: tracklistEntries.rawVersion,
    })
    .from(tracklistEntries)
    .where(
      and(
        ne(tracklistEntries.identification, "unidentified"),
        sql`${tracklistEntries.rawTitle} ~ '\\]\\s*$'`,
      ),
    );
  for (const row of labelled) {
    if (!row.title || !row.artist) continue;
    const split = splitVersion(row.title);
    const version = row.version ? stripLabel(row.version) : split.version;
    if (split.title === row.title && version === row.version) continue;
    const track = await resolveTrack(db, {
      artist: row.artist,
      title: split.title,
      version: version || null,
    });
    await db
      .update(tracklistEntries)
      .set({ trackId: track.trackId, rawTitle: split.title, rawVersion: version || null })
      .where(eq(tracklistEntries.id, row.id));
    if (row.trackId) touched.add(row.trackId);
    touched.add(track.trackId);
    rowsLinked += 1;
  }
  for (const trackId of touched) await refreshTrackPublication(db, trackId);

  // 2. Every remix or version gets its original.
  const versionRows = await db
    .select({ id: tracks.id, title: tracks.title })
    .from(tracks)
    .innerJoin(entities, eq(entities.id, tracks.id))
    .where(and(isNotNull(tracks.version), ne(tracks.version, ""), isNull(entities.mergedIntoId)));
  let originalsCreated = 0;
  for (const track of versionRows) {
    const credits = await db
      .select({ name: artists.name, role: trackArtists.role })
      .from(trackArtists)
      .innerJoin(artists, eq(artists.id, trackArtists.artistId))
      .where(eq(trackArtists.trackId, track.id))
      .orderBy(asc(trackArtists.position));
    const main = credits.filter((c) => c.role === "main").map((c) => c.name);
    if (main.length === 0) continue;
    const featured = credits.filter((c) => c.role === "featured").map((c) => c.name);
    const artist = `${main.join(" & ")}${featured.length > 0 ? ` ft. ${featured.join(" & ")}` : ""}`;
    const original = await resolveOneTrack(db, { artist, title: track.title, version: null });
    if (original.created) originalsCreated += 1;
    await refreshTrackPublication(db, track.id);
  }
  // 3. Rules for which pages are public and indexed changed over time: recheck them all.
  const allTracks = await db.select({ id: tracks.id }).from(tracks);
  for (const track of allTracks)
    await refreshTrackPublication(db, track.id, { withOriginal: false });
  const allArtists = await db.select({ id: artists.id }).from(artists);
  for (const artist of allArtists) await refreshArtistPublication(db, artist.id);

  return { versions: versionRows.length, originalsCreated, rowsLinked };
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
    setId: string;
    setSlug: string;
    setTitle: string;
    startSeconds: number | null;
    /** Where the next track of that set starts. */
    endSeconds: number | null;
    performedOn: string | null;
    youtubeUrl: string | null;
  }[];
  otherVersions: { slug: string; title: string; version: string | null }[];
  /** Every public version, original first, with the number of published sets it was in. */
  versions: {
    slug: string;
    title: string;
    version: string | null;
    sets: number;
    current: boolean;
  }[];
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
      endSeconds: sql<number | null>`(SELECT MIN(n.start_seconds) FROM tracklist_entries n
        WHERE n.dj_set_id = ${tracklistEntries.djSetId}
          AND n.start_seconds > ${tracklistEntries.startSeconds})`,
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

  // Every version of this track that has a public page, original first, with its sets.
  const familyIds = (await trackFamily(db, id)).map((t) => t.id);
  const versionRows =
    familyIds.length > 1
      ? await db
          .select({
            id: tracks.id,
            slug: tracks.slug,
            title: tracks.title,
            version: tracks.version,
            sets: sql<number>`count(distinct ${djSets.id}) filter (where ${djSets.visibility} = 'published' and ${tracklistEntries.identification} <> 'unidentified')`.mapWith(
              Number,
            ),
          })
          .from(tracks)
          .leftJoin(tracklistEntries, eq(tracklistEntries.trackId, tracks.id))
          .leftJoin(djSets, eq(djSets.id, tracklistEntries.djSetId))
          .where(and(inArray(tracks.id, familyIds), eq(tracks.visibility, "published")))
          .groupBy(tracks.id)
      : [];
  const versions = versionRows
    .map((v) => ({
      slug: v.slug,
      title: v.title,
      version: v.version,
      sets: v.sets,
      current: v.id === id,
    }))
    .sort(
      (x, y) =>
        Number(Boolean(x.version)) - Number(Boolean(y.version)) ||
        y.sets - x.sets ||
        (x.version ?? "").localeCompare(y.version ?? ""),
    );
  const otherVersions = versions.filter((v) => !v.current);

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
        setId: a.setId,
        setSlug: a.setSlug,
        setTitle: a.setTitle,
        startSeconds: a.startSeconds,
        endSeconds: a.endSeconds === null ? null : Number(a.endSeconds),
        performedOn: a.performedOn,
        youtubeUrl: youtubeSources.find((s) => s.djSetId === a.setId)?.url ?? null,
      })),
      otherVersions,
      versions: versions.length > 1 ? versions : [],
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
    .limit(500_000);
}

const NUMBERED_ARTIST = /^(?:#?\d{1,3}[.)]?\s+)?[[(]?(\d{1,2}(?::\d{2}){1,2})[\])]?\s*[-–—|.]?\s*/;

/**
 * Rows read before "01 00:01 Artist - Title" was understood: the number and time ended up in the
 * artist ("01 00:01 Sone."). Moves the time where it belongs, links the row to the right track,
 * and refreshes the wrong track and artist pages (they then have no plays and hide).
 */
export async function fixNumberedArtistRows(db: DbExecutor, limit = 300): Promise<number> {
  const rows = await db
    .select({
      id: tracklistEntries.id,
      trackId: tracklistEntries.trackId,
      artist: tracklistEntries.rawArtist,
      title: tracklistEntries.rawTitle,
      version: tracklistEntries.rawVersion,
      startSeconds: tracklistEntries.startSeconds,
    })
    .from(tracklistEntries)
    .where(
      sql`${tracklistEntries.rawArtist} ~ '^(#?[0-9]{1,3}[.)]?\\s+)?[\\[(]?[0-9]{1,2}(:[0-9]{2}){1,2}[\\])]?\\s'`,
    )
    .limit(limit);
  const oldTracks = new Set<string>();
  const newTracks = new Set<string>();
  for (const row of rows) {
    if (!row.artist) continue;
    const match = NUMBERED_ARTIST.exec(row.artist);
    if (!match) continue;
    const artist = row.artist.slice(match[0].length).trim();
    const seconds = match[1]!.split(":").reduce((total, part) => total * 60 + Number(part), 0);
    if (row.trackId) oldTracks.add(row.trackId);
    const isId = !artist || /^id$/i.test(artist) || !row.title || /^id$/i.test(row.title);
    let trackId: string | null = null;
    if (!isId) {
      const track = await resolveTrack(db, {
        artist,
        title: stripLabel(row.title!),
        version: row.version ? stripLabel(row.version) : null,
      });
      trackId = track.trackId;
      newTracks.add(trackId);
    }
    await db
      .update(tracklistEntries)
      .set({
        rawArtist: artist || null,
        trackId,
        startSeconds: row.startSeconds ?? seconds,
        ...(isId ? { identification: "unidentified" as const } : {}),
      })
      .where(eq(tracklistEntries.id, row.id));
  }
  for (const id of new Set([...oldTracks, ...newTracks])) await refreshTrackPublication(db, id);
  if (oldTracks.size > 0) {
    const credited = await db
      .selectDistinct({ id: trackArtists.artistId })
      .from(trackArtists)
      .where(inArray(trackArtists.trackId, [...oldTracks]));
    const { refreshArtistPublication } = await import("@/server/catalog/artists");
    for (const { id } of credited) await refreshArtistPublication(db, id);
  }
  return rows.length;
}

/**
 * Rows saved as named tracks although the title or artist is just "ID" ("ARTBAT & FORS – ID
 * (Doing It For Love)"): they are IDs. The row keeps the artist and the working name, loses its
 * track page, and goes back to ID Hunter.
 */
export async function fixIdTitledRows(db: DbExecutor, limit = 300): Promise<number> {
  const rows = await db
    .select({
      id: tracklistEntries.id,
      trackId: tracklistEntries.trackId,
      artist: tracklistEntries.rawArtist,
    })
    .from(tracklistEntries)
    .where(
      and(
        ne(tracklistEntries.identification, "unidentified"),
        sql`(${tracklistEntries.rawTitle} ~* '^\\s*id\\s*$' OR ${tracklistEntries.rawArtist} ~* '^\\s*id\\s*$')`,
      ),
    )
    .limit(limit);
  const oldTracks = new Set<string>();
  for (const row of rows) {
    if (row.trackId) oldTracks.add(row.trackId);
    await db
      .update(tracklistEntries)
      .set({
        identification: "unidentified",
        trackId: null,
        rawTitle: null,
        ...(row.artist && /^\s*id\s*$/i.test(row.artist) ? { rawArtist: null } : {}),
      })
      .where(eq(tracklistEntries.id, row.id));
  }
  for (const id of oldTracks) await refreshTrackPublication(db, id);
  if (oldTracks.size > 0) {
    const credited = await db
      .selectDistinct({ id: trackArtists.artistId })
      .from(trackArtists)
      .where(inArray(trackArtists.trackId, [...oldTracks]));
    const { refreshArtistPublication } = await import("@/server/catalog/artists");
    for (const { id } of credited) await refreshArtistPublication(db, id);
  }
  return rows.length;
}

/**
 * Sets whose rows have artists like "07:43" or "1 CHARMUR" (a time or track number read as the
 * artist): every row of the set is checked together, fixed rows get the right track, and the
 * wrong track and artist pages lose their plays and hide.
 */
export async function fixOddArtistSets(db: DbExecutor, maxSets = 25): Promise<number> {
  const { rows: sets } = await db.execute<{ id: string }>(sql`
    SELECT id FROM (
      SELECT DISTINCT dj_set_id AS id FROM tracklist_entries
      WHERE raw_artist ~ '^[\\[(]?([0-9]{1,2}:)?[0-9]{1,3}:[0-9]{2}[\\])]?$'
         OR raw_artist ~ '^[0-9]{1,3}\\s+\\S'
    ) odd
    ORDER BY random()
    LIMIT ${maxSets * 4}`);
  let changedRows = 0;
  let handled = 0;
  for (const { id } of sets) {
    if (handled >= maxSets) break;
    const entries = await db
      .select({
        id: tracklistEntries.id,
        trackId: tracklistEntries.trackId,
        artist: tracklistEntries.rawArtist,
        title: tracklistEntries.rawTitle,
        version: tracklistEntries.rawVersion,
        startSeconds: tracklistEntries.startSeconds,
        identification: tracklistEntries.identification,
      })
      .from(tracklistEntries)
      .where(eq(tracklistEntries.djSetId, id))
      .orderBy(asc(tracklistEntries.position));
    const copies = entries.map((e) => ({ ...e }));
    if (repairArtists(copies) === 0) continue;
    handled += 1;
    const oldTracks = new Set<string>();
    const touched = new Set<string>();
    for (let i = 0; i < entries.length; i += 1) {
      const before = entries[i]!;
      const after = copies[i]!;
      if (
        before.artist === after.artist &&
        before.title === after.title &&
        before.startSeconds === after.startSeconds
      )
        continue;
      changedRows += 1;
      if (before.trackId) oldTracks.add(before.trackId);
      let trackId: string | null = null;
      if (after.artist && after.title && after.identification !== "unidentified") {
        trackId = (
          await resolveTrack(db, {
            artist: after.artist,
            title: stripLabel(after.title),
            version: after.version ? stripLabel(after.version) : null,
          })
        ).trackId;
        touched.add(trackId);
      }
      await db
        .update(tracklistEntries)
        .set({
          rawArtist: after.artist,
          rawTitle: after.title,
          rawVersion: after.version,
          startSeconds: after.startSeconds,
          trackId,
          identification:
            after.identification === "unidentified"
              ? "unidentified"
              : before.identification === "identified" && trackId
                ? "identified"
                : "proposed",
        })
        .where(eq(tracklistEntries.id, before.id));
    }
    for (const trackId of new Set([...oldTracks, ...touched]))
      await refreshTrackPublication(db, trackId);
    if (oldTracks.size > 0) {
      const credited = await db
        .selectDistinct({ id: trackArtists.artistId })
        .from(trackArtists)
        .where(inArray(trackArtists.trackId, [...oldTracks]));
      const { refreshArtistPublication } = await import("@/server/catalog/artists");
      for (const { id: artistId } of credited) await refreshArtistPublication(db, artistId);
    }
  }
  return changedRows;
}

/** Unlinks credits that are not names ("1", "2026", "2023 Kick"…); their pages then hide. */
export async function dropNonNameCredits(db: DbExecutor): Promise<number> {
  const { isCreditName } = await import("@/features/tracks/credits");
  const { rows } = await db.execute<{ id: string; name: string }>(sql`
    SELECT a.id, a.name FROM artists a
    WHERE a.visibility = 'published'
      AND (a.name ~ '^[0-9]{1,4}$' OR a.name ~* 'anniversary' OR a.name LIKE '%/%'
        OR a.name ~* '^(19|20)[0-9]{2} ')
    LIMIT 200`);
  const bad = rows.filter((r) => !isCreditName(r.name));
  if (bad.length === 0) return 0;
  await db.delete(trackArtists).where(
    inArray(
      trackArtists.artistId,
      bad.map((b) => b.id),
    ),
  );
  const { refreshArtistPublication } = await import("@/server/catalog/artists");
  for (const { id } of bad) await refreshArtistPublication(db, id);
  return bad.length;
}

/**
 * Track credits with extra text around the artist ("GUEST MIX: X: Name", "[ 11:30 ] Name",
 * "Name Extended", "Name 2025"): renamed to the clean name, or moved to the artist who already
 * has it (the old page redirects there); credits that are a track title are dropped. Only
 * artists without sets of their own. A batch a run.
 */
export async function fixCreditNames(db: DbExecutor, limit = 80): Promise<number> {
  const { rows } = await db.execute<{ id: string; name: string }>(sql`
    SELECT a.id, a.name FROM artists a JOIN entities en ON en.id = a.id
    WHERE en.merged_into_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM dj_set_artists d WHERE d.artist_id = a.id)
      AND (a.name ~ E'[\\u200b-\\u200f\\u2060\\ufeff]' OR a.name ~ '^[^[:alnum:]&]' OR a.name ~ '^&[[:space:]]'
        OR a.name ~ '^[0-9]{1,3}: ' OR a.name ~ ':' OR a.name ~ '[)]$'
        OR a.name ~* '[[:space:]](extended|private|bootleg|intro|outro|vip|unreleased|edit|mashup|(19|20)[0-9]{2})$'
        OR a.name ~* '^(unknown( artist)?|id|id id|mix [0-9]+|various artists?|tba|untitled)$')
    ORDER BY a.id
    LIMIT ${limit}`);
  const { refreshArtistPublication } = await import("@/server/catalog/artists");
  let fixed = 0;
  for (const row of rows) {
    const clean = cleanCreditName(row.name);
    if (clean === row.name) continue;
    if (clean === null) {
      await db.delete(trackArtists).where(eq(trackArtists.artistId, row.id));
      await refreshArtistPublication(db, row.id);
      fixed++;
      continue;
    }
    const key = normalizeName(clean);
    const { rows: found } = await db.execute<{ id: string }>(sql`
      SELECT a.id FROM artists a JOIN entities en ON en.id = a.id
      WHERE a.name_normalized = ${key} AND a.id <> ${row.id}::uuid AND en.merged_into_id IS NULL
      LIMIT 1`);
    const target = found[0]?.id;
    if (target) {
      await db.execute(sql`
        UPDATE track_artists t SET artist_id = ${target}::uuid
        WHERE t.artist_id = ${row.id}::uuid AND NOT EXISTS (SELECT 1 FROM track_artists o
          WHERE o.track_id = t.track_id AND o.role = t.role AND o.artist_id = ${target}::uuid)`);
      await db.delete(trackArtists).where(eq(trackArtists.artistId, row.id));
      await mergeEntities(db, {
        kind: "artist",
        sourceId: row.id,
        targetId: target,
        reason: `Credit cleanup: "${row.name}" is ${clean}.`,
      }).catch((error: unknown) => console.error("[credits] merge", error));
      await refreshArtistPublication(db, row.id);
      await refreshArtistPublication(db, target);
    } else {
      await db.execute(sql`
        UPDATE artists SET name = ${clean}, name_normalized = ${key}, updated_at = now()
        WHERE id = ${row.id}::uuid`);
      await refreshArtistPublication(db, row.id);
    }
    fixed++;
  }
  return fixed;
}
