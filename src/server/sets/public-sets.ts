import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { genreIn } from "@/server/genres/genres";
import { isReleased } from "@/server/seo/index-release";
import type { SetPlatformId } from "@/features/dj-sets/platforms";
import type { PlayStyle } from "@/features/dj-sets/play-styles";
import { evaluateSetIndexability, playableSet } from "@/features/dj-sets/seo";
import type { DjSetSummary } from "@/features/dj-sets/types";
import { AppError } from "@/lib/errors";
import { RESERVED_SLUGS, slugSchema } from "@/lib/validation/common";
import {
  artists,
  djSetArtists,
  djSets,
  entities,
  events,
  festivalEditions,
  festivals,
  setGenres,
  setSources,
  slugRedirects,
  stages,
  tracklistEntries,
  tracks,
  venues,
} from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

/** Visibility values whose page can be opened by URL. Only "published" is listed and indexed. */
const VIEWABLE = ["published", "unlisted"] as const;
const MAX_MERGE_HOPS = 5;

export type PublicSet = {
  id: string;
  slug: string;
  displayTitle: string;
  visibility: "published" | "unlisted";
  indexable: boolean;
  performedOn: string | null;
  /** When the recording went online (earliest source), "YYYY-MM-DD". */
  uploadedOn: string | null;
  publishedAt: Date | null;
  updatedAt: Date;
  performers: { name: string; slug: string; isPublic: boolean }[];
  /** `path` is set only when the event's page is public. */
  event: { name: string; path: string | null } | null;
  festival: {
    name: string;
    year: number;
    label: string | null;
    /** Public festival page and edition page, when they are public. */
    festivalPath: string | null;
    editionPath: string | null;
  } | null;
  stage: { name: string } | null;
  venue: {
    name: string;
    city: string | null;
    countryCode: string | null;
    /** Public venue page, when it is public. */
    path: string | null;
  } | null;
  sources: {
    platform: SetPlatformId;
    url: string;
    externalId: string;
    thumbnailUrl: string | null;
    durationSeconds: number | null;
  }[];
  entries: {
    position: number;
    startSeconds: number | null;
    artist: string | null;
    title: string | null;
    version: string | null;
    identification: "identified" | "proposed" | "unidentified";
    officiallyConfirmed: boolean;
    playStyle: PlayStyle;
    /** Played together with the previous row ("w/"). */
    withPrevious: boolean;
    /** Address of the verified track's page (only when that page is public). */
    trackSlug: string | null;
  }[];
};

export type PublicSetLookup =
  { kind: "found"; set: PublicSet } | { kind: "redirect"; slug: string } | { kind: "not_found" };

/** Follows merges to the record that a duplicate now points to. */
async function finalEntityId(db: DbExecutor, entityId: string): Promise<string> {
  let current = entityId;
  for (let hop = 0; hop < MAX_MERGE_HOPS; hop += 1) {
    const [row] = await db
      .select({ mergedIntoId: entities.mergedIntoId })
      .from(entities)
      .where(eq(entities.id, current));
    if (!row?.mergedIntoId) return current;
    current = row.mergedIntoId;
  }
  return current;
}

async function viewableSlugOf(db: DbExecutor, setId: string): Promise<string | null> {
  const [row] = await db
    .select({ slug: djSets.slug })
    .from(djSets)
    .where(and(eq(djSets.id, setId), inArray(djSets.visibility, [...VIEWABLE])));
  return row?.slug ?? null;
}

async function loadSet(db: DbExecutor, setId: string): Promise<PublicSet | null> {
  const [row] = await db
    .select({
      set: djSets,
      eventName: events.name,
      eventSlug: events.slug,
      eventVisibility: events.visibility,
      festivalName: festivals.name,
      festivalSlug: festivals.slug,
      festivalVisibility: festivals.visibility,
      editionSlug: festivalEditions.slug,
      editionVisibility: festivalEditions.visibility,
      festivalYear: festivalEditions.year,
      festivalLabel: festivalEditions.label,
      stageName: stages.name,
      venueName: venues.name,
      venueCity: venues.city,
      venueCountry: venues.countryCode,
      venueSlug: venues.slug,
      venueVisibility: venues.visibility,
    })
    .from(djSets)
    .leftJoin(events, eq(events.id, djSets.eventId))
    .leftJoin(festivalEditions, eq(festivalEditions.id, djSets.festivalEditionId))
    .leftJoin(festivals, eq(festivals.id, festivalEditions.festivalId))
    .leftJoin(stages, eq(stages.id, djSets.stageId))
    .leftJoin(venues, eq(venues.id, djSets.venueId))
    .where(eq(djSets.id, setId));
  if (!row) return null;
  const { set } = row;
  if (set.visibility !== "published" && set.visibility !== "unlisted") return null;

  const performerRows = await db
    .select({ name: artists.name, slug: artists.slug, visibility: artists.visibility })
    .from(djSetArtists)
    .innerJoin(artists, eq(artists.id, djSetArtists.artistId))
    .where(eq(djSetArtists.djSetId, setId))
    .orderBy(asc(djSetArtists.position));
  const sources = await db
    .select({
      platform: setSources.platform,
      url: setSources.url,
      externalId: setSources.externalId,
      thumbnailUrl: setSources.thumbnailUrl,
      durationSeconds: setSources.durationSeconds,
      uploadedAt: setSources.uploadedAt,
    })
    .from(setSources)
    .where(eq(setSources.djSetId, setId))
    .orderBy(asc(setSources.createdAt));
  const entries = await db
    .select({
      position: tracklistEntries.position,
      startSeconds: tracklistEntries.startSeconds,
      artist: tracklistEntries.rawArtist,
      title: tracklistEntries.rawTitle,
      version: tracklistEntries.rawVersion,
      identification: tracklistEntries.identification,
      officiallyConfirmed: tracklistEntries.officiallyConfirmed,
      playStyle: tracklistEntries.playStyle,
      withPrevious: tracklistEntries.withPrevious,
      trackSlug: tracks.slug,
      trackVisibility: tracks.visibility,
    })
    .from(tracklistEntries)
    .leftJoin(tracks, eq(tracks.id, tracklistEntries.trackId))
    .where(eq(tracklistEntries.djSetId, setId))
    .orderBy(asc(tracklistEntries.position));

  return {
    id: set.id,
    slug: set.slug,
    displayTitle: set.displayTitle,
    visibility: set.visibility,
    indexable: set.indexable,
    performedOn: set.performedOn,
    uploadedOn:
      sources
        .map((source) => source.uploadedAt)
        .filter((date): date is Date => date !== null)
        .sort((a, b) => a.getTime() - b.getTime())[0]
        ?.toISOString()
        .slice(0, 10) ?? null,
    publishedAt: set.publishedAt,
    updatedAt: set.updatedAt,
    performers: performerRows.map((p) => ({
      name: p.name,
      slug: p.slug,
      isPublic: p.visibility === "published",
    })),
    event: row.eventName
      ? {
          name: row.eventName,
          path: row.eventVisibility === "published" ? `/events/${row.eventSlug}` : null,
        }
      : null,
    festival:
      row.festivalName && row.festivalYear
        ? {
            name: row.festivalName,
            year: row.festivalYear,
            label: row.festivalLabel,
            festivalPath:
              row.festivalVisibility === "published" ? `/festivals/${row.festivalSlug}` : null,
            editionPath:
              row.festivalVisibility === "published" && row.editionVisibility === "published"
                ? `/festivals/${row.festivalSlug}/${row.editionSlug}`
                : null,
          }
        : null,
    stage: row.stageName ? { name: row.stageName } : null,
    venue: row.venueName
      ? {
          name: row.venueName,
          city: row.venueCity,
          countryCode: row.venueCountry,
          path: row.venueVisibility === "published" ? `/venues/${row.venueSlug}` : null,
        }
      : null,
    sources,
    entries: entries.map(({ trackSlug, trackVisibility, ...entry }) => ({
      ...entry,
      trackSlug:
        entry.identification !== "unidentified" && trackVisibility === "published"
          ? trackSlug
          : null,
    })),
  };
}

/**
 * Finds the public page for a slug. Old slugs and merged duplicates answer with a
 * redirect to the current page; drafts and removed sets are not found.
 */
export async function getPublicSetBySlug(db: DbExecutor, slug: string): Promise<PublicSetLookup> {
  if (!slugSchema.safeParse(slug).success) return { kind: "not_found" };

  const [current] = await db
    .select({ id: djSets.id, mergedIntoId: entities.mergedIntoId })
    .from(djSets)
    .innerJoin(entities, eq(entities.id, djSets.id))
    .where(eq(djSets.slug, slug));

  let entityId: string | null = null;
  if (current) {
    if (!current.mergedIntoId) {
      const set = await loadSet(db, current.id);
      return set ? { kind: "found", set } : { kind: "not_found" };
    }
    entityId = current.id;
  } else {
    const [redirect] = await db
      .select({ entityId: slugRedirects.entityId })
      .from(slugRedirects)
      .where(and(eq(slugRedirects.kind, "dj_set"), eq(slugRedirects.oldSlug, slug)));
    entityId = redirect?.entityId ?? null;
  }
  if (!entityId) return { kind: "not_found" };

  const target = await viewableSlugOf(db, await finalEntityId(db, entityId));
  return target && target !== slug ? { kind: "redirect", slug: target } : { kind: "not_found" };
}

/** Evaluates (without saving) whether a set may be indexed, with the reasons when it may not. */
export async function computeSetIndexability(db: DbExecutor, setId: string) {
  const [set] = await db
    .select({ visibility: djSets.visibility, mergedIntoId: entities.mergedIntoId })
    .from(djSets)
    .innerJoin(entities, eq(entities.id, djSets.id))
    .where(eq(djSets.id, setId));
  if (!set) throw new AppError("NOT_FOUND", "This set no longer exists.");
  const [performers] = await db
    .select({ n: count() })
    .from(djSetArtists)
    .where(eq(djSetArtists.djSetId, setId));
  const [sources] = await db
    .select({ n: count() })
    .from(setSources)
    .where(eq(setSources.djSetId, setId));
  const entries = await db
    .select({
      artist: tracklistEntries.rawArtist,
      title: tracklistEntries.rawTitle,
      identification: tracklistEntries.identification,
    })
    .from(tracklistEntries)
    .where(eq(tracklistEntries.djSetId, setId));

  return evaluateSetIndexability({
    visibility: set.visibility,
    isMerged: Boolean(set.mergedIntoId),
    performerCount: performers?.n ?? 0,
    sourceCount: sources?.n ?? 0,
    entries,
  });
}

/** Recomputes and stores whether a set may be indexed. */
export async function refreshSetIndexability(db: DbExecutor, setId: string) {
  const result = await computeSetIndexability(db, setId);
  // Gradual opening: a good set waits for its turn to be released (see index-release).
  const indexable = result.indexable && (await isReleased(db, setId));
  await db.update(djSets).set({ indexable }).where(eq(djSets.id, setId));
  return { ...result, indexable };
}

/**
 * Changes a set's address. The old address keeps working as a 301 redirect.
 */
export async function changeSetSlug(
  db: DbExecutor,
  setId: string,
  requested: string,
): Promise<{ ok: true; slug: string } | { ok: false; message: string }> {
  const parsed = slugSchema.safeParse(requested.trim().toLowerCase());
  if (!parsed.success) {
    return {
      ok: false,
      message: "Use lowercase letters, numbers and single hyphens, e.g. artist-club-2025.",
    };
  }
  const slug = parsed.data;
  if (RESERVED_SLUGS.has(slug))
    return { ok: false, message: "This address is reserved. Choose another one." };
  const [set] = await db.select({ slug: djSets.slug }).from(djSets).where(eq(djSets.id, setId));
  if (!set) return { ok: false, message: "This set no longer exists." };
  if (set.slug === slug) return { ok: true, slug };

  const [takenBySet] = await db.select({ id: djSets.id }).from(djSets).where(eq(djSets.slug, slug));
  if (takenBySet) return { ok: false, message: "Another set already uses this address." };
  const [takenByRedirect] = await db
    .select({ entityId: slugRedirects.entityId })
    .from(slugRedirects)
    .where(and(eq(slugRedirects.kind, "dj_set"), eq(slugRedirects.oldSlug, slug)));
  if (takenByRedirect && takenByRedirect.entityId !== setId) {
    return {
      ok: false,
      message: "This address used to belong to another set and still redirects there.",
    };
  }

  // Taking back one of the set's own old addresses: that redirect is no longer needed.
  await db
    .delete(slugRedirects)
    .where(and(eq(slugRedirects.kind, "dj_set"), eq(slugRedirects.oldSlug, slug)));
  await db
    .insert(slugRedirects)
    .values({ kind: "dj_set", oldSlug: set.slug, entityId: setId })
    .onConflictDoUpdate({
      target: [slugRedirects.kind, slugRedirects.oldSlug],
      set: { entityId: setId },
    });
  await db.update(djSets).set({ slug }).where(eq(djSets.id, setId));
  return { ok: true, slug };
}

/** Published (listed) sets for /sets, newest first. Unlisted sets are not listed. */
export async function listPublishedSets(
  db: DbExecutor,
  limit = 50,
  offset = 0,
  options: { genre?: string } = {},
): Promise<DjSetSummary[]> {
  const sets = await db
    .select({ id: djSets.id })
    .from(djSets)
    .innerJoin(entities, eq(entities.id, djSets.id))
    .where(
      and(
        eq(djSets.visibility, "published"),
        isNull(entities.mergedIntoId),
        options.genre
          ? sql`exists (select 1 from set_genres g where g.dj_set_id = ${djSets.id} and ${genreIn(sql`g.genre`, options.genre)})`
          : undefined,
      ),
    )
    .orderBy(desc(djSets.publishedAt), desc(djSets.id))
    .limit(limit)
    .offset(offset);
  return summarizeSets(
    db,
    sets.map((s) => s.id),
  );
}

/**
 * Card data for the given published sets, in the given order. Only confirmed facts:
 * the occasion label comes from the editor's links, never from the platform title.
 */
export async function summarizeSets(db: DbExecutor, ids: string[]): Promise<DjSetSummary[]> {
  if (ids.length === 0) return [];
  const sets = await db
    .select({
      id: djSets.id,
      slug: djSets.slug,
      displayTitle: djSets.displayTitle,
      performedOn: djSets.performedOn,
      eventName: events.name,
      festivalName: festivals.name,
      festivalYear: festivalEditions.year,
      festivalLabel: festivalEditions.label,
    })
    .from(djSets)
    .leftJoin(events, eq(events.id, djSets.eventId))
    .leftJoin(festivalEditions, eq(festivalEditions.id, djSets.festivalEditionId))
    .leftJoin(festivals, eq(festivals.id, festivalEditions.festivalId))
    .where(and(inArray(djSets.id, ids), eq(djSets.visibility, "published")));

  const performerRows = await db
    .select({ djSetId: djSetArtists.djSetId, name: artists.name, position: djSetArtists.position })
    .from(djSetArtists)
    .innerJoin(artists, eq(artists.id, djSetArtists.artistId))
    .where(inArray(djSetArtists.djSetId, ids))
    .orderBy(asc(djSetArtists.position));
  const genreRows = await db
    .select({ djSetId: setGenres.djSetId, genre: setGenres.genre })
    .from(setGenres)
    .where(inArray(setGenres.djSetId, ids));
  const sourceRows = await db
    .select({
      djSetId: setSources.djSetId,
      platform: setSources.platform,
      url: setSources.url,
      externalId: setSources.externalId,
      thumbnailUrl: setSources.thumbnailUrl,
    })
    .from(setSources)
    .where(inArray(setSources.djSetId, ids))
    .orderBy(asc(setSources.createdAt));
  const entryRows = await db
    .select({
      djSetId: tracklistEntries.djSetId,
      identification: tracklistEntries.identification,
      officiallyConfirmed: tracklistEntries.officiallyConfirmed,
    })
    .from(tracklistEntries)
    .where(inArray(tracklistEntries.djSetId, ids));

  const byId = new Map(sets.map((set) => [set.id, set]));
  return ids.flatMap((id) => {
    const set = byId.get(id);
    if (!set) return [];
    const entries = entryRows.filter((e) => e.djSetId === set.id);
    const sources = sourceRows.filter((s) => s.djSetId === set.id);
    const artistNames = performerRows.filter((p) => p.djSetId === set.id).map((p) => p.name);
    const playable = playableSet({
      slug: set.slug,
      title: set.displayTitle,
      performers: artistNames,
      sources,
    });
    const eventLabel = set.festivalName
      ? [set.festivalName, set.festivalYear, set.festivalLabel].filter(Boolean).join(" ")
      : (set.eventName ?? undefined);
    return [
      {
        slug: set.slug,
        displayTitle: set.displayTitle,
        artistNames,
        genres: genreRows.filter((g) => g.djSetId === set.id).map((g) => g.genre),
        eventLabel,
        performedOn: set.performedOn ?? undefined,
        sources: [...new Set(sources.map((s) => s.platform))],
        trackCount: entries.length,
        unidentifiedCount: entries.filter((e) => e.identification === "unidentified").length,
        verifiedCount: entries.filter(
          (e) => e.identification === "identified" || e.officiallyConfirmed,
        ).length,
        ...(playable ? { playable } : {}),
      },
    ];
  });
}

/** Sets that belong in the sitemap: published, indexable and not merged. */
export async function listIndexableSets(
  db: DbExecutor,
): Promise<{ slug: string; updatedAt: Date }[]> {
  return db
    .select({ slug: djSets.slug, updatedAt: djSets.updatedAt })
    .from(djSets)
    .innerJoin(entities, eq(entities.id, djSets.id))
    .where(
      and(
        eq(djSets.visibility, "published"),
        eq(djSets.indexable, true),
        isNull(entities.mergedIntoId),
      ),
    )
    .orderBy(desc(djSets.updatedAt))
    .limit(500_000);
}

/** True when at least one set page is indexable (decides whether /sets itself is indexed). */
export async function hasIndexableSets(db: DbExecutor): Promise<boolean> {
  const [row] = await db
    .select({ n: count() })
    .from(djSets)
    .where(and(eq(djSets.visibility, "published"), eq(djSets.indexable, true)));
  return (row?.n ?? 0) > 0;
}
