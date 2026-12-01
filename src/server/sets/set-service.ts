import { isGenreSlug } from "@/features/genres/genres";
import { stripLabel } from "@/features/set-editor/tracklist-parser";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, or, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  splitPerformers,
  type SaveSetInput,
  type SetFormValues,
} from "@/features/set-editor/schema";
import { formatTimestamp, parseTimestamp } from "@/features/set-editor/timestamps";
import { normalizeName } from "@/lib/text/normalize";
import { slugify } from "@/lib/validation/common";
import { refreshArtistPublication, resolveArtistName } from "@/server/catalog/artists";
import { uniqueSlug } from "@/server/catalog/slugs";
import { refreshTrackPublication, resolveTrack } from "@/server/catalog/tracks";
import {
  artists,
  djSetArtists,
  setGenres,
  djSets,
  setSources,
  trackArtists,
  tracklistEntries,
} from "@/server/db/schema";
import type * as schema from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { createEntity } from "@/server/entities/registry";
import {
  applyOccasion,
  mergeLinks,
  occasionForEditor,
  occasionLinksOf,
  refreshOccasions,
  type OccasionLinks,
} from "@/server/catalog/occasions";
import { refreshSetIndexability } from "@/server/sets/public-sets";

export type SaveResult =
  | {
      ok: true;
      setId: string;
      createdArtists: number;
      artistsToReview: number;
      createdTracks: number;
      tracksToReview: number;
      createdOccasions: number;
      occasionsToReview: number;
    }
  | { ok: false; message: string; existingSetId?: string };

/** Artists and tracks whose public pages depend on this set. */
async function dependants(db: DbExecutor, setId: string) {
  const performerRows = await db
    .select({ id: djSetArtists.artistId })
    .from(djSetArtists)
    .where(eq(djSetArtists.djSetId, setId));
  const trackRows = await db
    .selectDistinct({ id: tracklistEntries.trackId })
    .from(tracklistEntries)
    .where(and(eq(tracklistEntries.djSetId, setId), isNotNull(tracklistEntries.trackId)));
  const trackIds = trackRows.map((r) => r.id).filter((id): id is string => Boolean(id));
  const creditRows =
    trackIds.length > 0
      ? await db
          .selectDistinct({ id: trackArtists.artistId })
          .from(trackArtists)
          .where(inArray(trackArtists.trackId, trackIds))
      : [];
  return {
    artistIds: new Set([...performerRows, ...creditRows].map((r) => r.id)),
    trackIds: new Set(trackIds),
    occasions: await occasionLinksOf(db, setId),
  };
}

/**
 * Recomputes visibility/indexability of the set, its artists and its tracks.
 * `before` holds the records linked before an edit, so pages that lost an appearance update too.
 */
async function refreshCatalog(
  db: DbExecutor,
  setId: string,
  before?: { artistIds: Set<string>; trackIds: Set<string>; occasions: OccasionLinks },
) {
  await refreshSetIndexability(db, setId);
  const after = await dependants(db, setId);
  const trackIds = new Set([...after.trackIds, ...(before?.trackIds ?? [])]);
  const artistIds = new Set([...after.artistIds, ...(before?.artistIds ?? [])]);
  for (const id of trackIds) await refreshTrackPublication(db, id);
  for (const id of artistIds) await refreshArtistPublication(db, id);
  await refreshOccasions(
    db,
    before ? mergeLinks(after.occasions, before.occasions) : after.occasions,
  );
}

/** Recomputes a set's page and every page that depends on it (artists, tracks, festivals…). */
export async function refreshSetPages(db: DbExecutor, setId: string) {
  await refreshCatalog(db, setId);
}

async function replacePerformersAndEntries(db: DbExecutor, setId: string, form: SetFormValues) {
  const stats = {
    createdArtists: 0,
    artistsToReview: 0,
    createdTracks: 0,
    tracksToReview: 0,
    createdOccasions: 0,
    occasionsToReview: 0,
  };
  // Older callers send no occasion: then existing links stay as they are.
  if (form.occasion) Object.assign(stats, await applyOccasion(db, setId, form));
  if (form.genres) {
    await db.delete(setGenres).where(eq(setGenres.djSetId, setId));
    const genres = [...new Set(form.genres)];
    if (genres.length > 0) {
      await db.insert(setGenres).values(genres.map((genre) => ({ djSetId: setId, genre })));
    }
  }
  const seen = new Set<string>();
  await db.delete(djSetArtists).where(eq(djSetArtists.djSetId, setId));
  let position = 0;
  for (const name of splitPerformers(form.performers)) {
    const resolved = await resolveArtistName(db, name);
    if (resolved.created) stats.createdArtists += 1;
    if (resolved.needsReview) stats.artistsToReview += 1;
    if (seen.has(resolved.artistId)) continue;
    seen.add(resolved.artistId);
    await db.insert(djSetArtists).values({
      djSetId: setId,
      artistId: resolved.artistId,
      role: seen.size > 1 ? "b2b" : "performer",
      position: position++,
    });
  }

  await db.delete(tracklistEntries).where(eq(tracklistEntries.djSetId, setId));
  const rows = [];
  for (const [index, entry] of form.entries.entries()) {
    // Owner's rule: every named track gets its own track page (where it was played, its
    // remixes and mashups). Whether the row is verified is kept separately and shown as such.
    let trackId: string | null = null;
    const artist = cleanArtist(entry.artist);
    const title = smartCase(stripLabel(entry.title ?? ""));
    const version = smartCase(stripLabel(entry.version ?? ""));
    if (!entry.isId && artist && title) {
      const track = await resolveTrack(db, {
        artist,
        title,
        version: version || null,
      });
      trackId = track.trackId;
      stats.createdArtists += track.createdArtists;
      stats.artistsToReview += track.artistsToReview;
      if (track.created) stats.createdTracks += 1;
      if (track.needsReview) stats.tracksToReview += 1;
    }
    rows.push({
      djSetId: setId,
      position: index + 1,
      startSeconds: entry.timestamp ? parseTimestamp(entry.timestamp) : null,
      trackId,
      rawArtist: artist || null,
      rawTitle: title || null,
      rawVersion: version || null,
      identification: entry.isId
        ? ("unidentified" as const)
        : trackId && entry.verified
          ? ("identified" as const)
          : ("proposed" as const),
      // Official confirmation (by the artist or label) is set by an editor on a verified row.
      officiallyConfirmed: Boolean(entry.confirmed && entry.verified && trackId),
      playStyle: entry.playStyle ?? "standard",
      withPrevious: index > 0 && entry.withPrevious === true,
    });
  }
  if (rows.length > 0) await db.insert(tracklistEntries).values(rows);

  const tracklistStatus = rows.length === 0 ? "none" : "partial";
  await db.update(djSets).set({ tracklistStatus }).where(eq(djSets.id, setId));
  return stats;
}

/** Creates a draft set from an import, or updates an existing set. One transaction. */
/** Bullets and marks some tracklists put before the artist ("= Artist", "• Artist"). */
function cleanArtist(artist: string | undefined): string {
  return smartCase((artist ?? "").replace(/^[=•*·>~+]+\s*/, "").trim());
}

const LOWER_WORDS = new Set(["ft.", "feat.", "ft", "feat", "vs", "vs.", "x", "b2b", "&", "and"]);

/**
 * Text typed all in lower case gets capitals: "radical redemption" → "Radical Redemption",
 * short words without vowels are abbreviations: "db & stf" → "DB & STF". Text with any capital
 * letter is kept exactly as typed (stylised names); editors can still correct a row by hand.
 */
export function smartCase(value: string): string {
  if (!value || value !== value.toLowerCase() || !/[a-z]/.test(value)) return value;
  return value
    .split(/(\s+)/)
    .map((word, index) =>
      index > 0 && LOWER_WORDS.has(word)
        ? word
        : /^[b-df-hj-np-tv-xz]{2,4}$/.test(word)
          ? word.toUpperCase()
          : word.replace(/^(\p{Ll})/u, (c) => c.toUpperCase()),
    )
    .join("");
}

export async function saveSet(
  db: NodePgDatabase<typeof schema>,
  /** withoutSource: a set added with its name and tracklist only (no recording to link). */
  input: SaveSetInput & { withoutSource?: boolean },
): Promise<SaveResult> {
  const { form } = input;
  const displayTitle = form.displayTitle.trim();
  const values = {
    displayTitle,
    displayTitleNormalized: normalizeName(displayTitle),
    performedOn: form.performedOn || null,
  };

  return db.transaction(async (tx): Promise<SaveResult> => {
    if (input.setId) {
      const updated = await tx
        .update(djSets)
        .set(values)
        .where(eq(djSets.id, input.setId))
        .returning({ id: djSets.id });
      if (updated.length === 0) return { ok: false, message: "This set no longer exists." };
      const before = await dependants(tx, input.setId);
      const stats = await replacePerformersAndEntries(tx, input.setId, form);
      // Pages may become thin (or rich enough) after an edit — the set's and its artists'/tracks'.
      await refreshCatalog(tx, input.setId, before);
      return { ok: true, setId: input.setId, ...stats };
    }

    const source = input.source ?? null;
    if (!source && !input.withoutSource)
      return { ok: false, message: "Import a link before saving a new set." };

    if (source) {
      const [existing] = await tx
        .select({ djSetId: setSources.djSetId })
        .from(setSources)
        .where(
          or(
            and(
              eq(setSources.platform, source.platform),
              eq(setSources.externalId, source.externalId),
            ),
            eq(setSources.url, source.canonicalUrl),
          ),
        )
        .limit(1);
      if (existing) {
        return {
          ok: false,
          message: "This upload is already in the catalogue.",
          existingSetId: existing.djSetId,
        };
      }
    } else {
      // No recording: the same title is the only way to spot a duplicate.
      const [same] = await tx
        .select({ id: djSets.id })
        .from(djSets)
        .where(eq(djSets.displayTitleNormalized, values.displayTitleNormalized))
        .limit(1);
      if (same) {
        return {
          ok: false,
          message: "A set with this name is already in the catalogue.",
          existingSetId: same.id,
        };
      }
    }

    const setId = await createEntity(tx, "dj_set");
    await tx.insert(djSets).values({
      id: setId,
      slug: await uniqueSlug(tx, "set", slugify(displayTitle)),
      ...values,
      durationSeconds: source?.durationSeconds ?? null,
    });
    if (source)
      await tx.insert(setSources).values({
        djSetId: setId,
        platform: source.platform,
        externalId: source.externalId,
        url: source.canonicalUrl,
        originalTitle: source.title,
        originalDescription: source.description,
        thumbnailUrl: source.thumbnailUrl,
        durationSeconds: source.durationSeconds,
        uploadedAt: source.uploadedAt ? new Date(source.uploadedAt) : null,
        fetchedAt: source.title ? new Date() : null,
      });
    const stats = await replacePerformersAndEntries(tx, setId, form);
    await refreshCatalog(tx, setId);
    return { ok: true, setId, ...stats };
  });
}

/** Publishes a set. Tracklist proposals stay proposals; the page is not indexed yet. */
export async function publishSet(
  db: DbExecutor,
  setId: string,
): Promise<{ ok: boolean; message?: string }> {
  const [set] = await db.select().from(djSets).where(eq(djSets.id, setId));
  if (!set) return { ok: false, message: "This set no longer exists." };
  const [performers] = await db
    .select({ n: count() })
    .from(djSetArtists)
    .where(eq(djSetArtists.djSetId, setId));
  if (!performers?.n)
    return { ok: false, message: "Add at least one performer before publishing." };

  await db
    .update(djSets)
    .set({ visibility: "published", publishedAt: set.publishedAt ?? new Date() })
    .where(eq(djSets.id, setId));
  // Indexed only when the page is good enough; artist and track pages follow.
  await refreshCatalog(db, setId);
  return { ok: true };
}

/** Takes a set back to draft (also stops indexing). */
export async function unpublishSet(db: DbExecutor, setId: string): Promise<void> {
  await db
    .update(djSets)
    .set({ visibility: "draft", indexable: false })
    .where(eq(djSets.id, setId));
  await refreshCatalog(db, setId);
}

export type EditorSet = {
  id: string;
  slug: string;
  visibility: string;
  form: SetFormValues;
  sources: { platform: string; url: string; originalTitle: string | null }[];
};

/** Loads a set in the editor's shape. */
export async function getSetForEditor(db: DbExecutor, setId: string): Promise<EditorSet | null> {
  const [set] = await db.select().from(djSets).where(eq(djSets.id, setId));
  if (!set) return null;
  const performerRows = await db
    .select({ name: artists.name })
    .from(djSetArtists)
    .innerJoin(artists, eq(artists.id, djSetArtists.artistId))
    .where(eq(djSetArtists.djSetId, setId))
    .orderBy(asc(djSetArtists.position));
  const entries = await db
    .select()
    .from(tracklistEntries)
    .where(eq(tracklistEntries.djSetId, setId))
    .orderBy(asc(tracklistEntries.position));
  const sources = await db
    .select({
      platform: setSources.platform,
      url: setSources.url,
      originalTitle: setSources.originalTitle,
    })
    .from(setSources)
    .where(eq(setSources.djSetId, setId));

  return {
    id: set.id,
    slug: set.slug,
    visibility: set.visibility,
    sources,
    form: {
      displayTitle: set.displayTitle,
      performers: performerRows.map((row) => row.name).join(", "),
      performedOn: set.performedOn ?? "",
      occasion: await occasionForEditor(db, setId),
      genres: (
        await db
          .select({ genre: setGenres.genre })
          .from(setGenres)
          .where(eq(setGenres.djSetId, setId))
      )
        .map((row) => row.genre)
        .filter(isGenreSlug),
      entries: entries.map((entry) => ({
        timestamp: entry.startSeconds === null ? "" : formatTimestamp(entry.startSeconds),
        artist: entry.rawArtist ?? "",
        title: entry.rawTitle ?? "",
        version: entry.rawVersion ?? "",
        isId: entry.identification === "unidentified",
        verified: entry.identification === "identified",
        confirmed: entry.officiallyConfirmed,
        playStyle: entry.playStyle,
        withPrevious: entry.withPrevious,
        raw: "",
      })),
    },
  };
}

export type SetListItem = {
  id: string;
  displayTitle: string;
  visibility: string;
  entryCount: number;
  updatedAt: Date;
};

/** Sets for the editor's list, newest first. */
export const SET_LIST_PAGE_SIZE = 50;

/** Sets for the editor's list, newest first; searchable by name or performer, filterable by status. */
export async function listSets(
  db: DbExecutor,
  options: { q?: string; status?: "draft" | "published" | "removed"; page?: number } = {},
): Promise<SetListItem[] & { hasMore?: boolean }> {
  const page = Math.max(1, Math.min(options.page ?? 1, 500));
  const q = options.q ? normalizeName(options.q) : "";
  const entryCounts = db
    .select({ djSetId: tracklistEntries.djSetId, n: count().as("n") })
    .from(tracklistEntries)
    .groupBy(tracklistEntries.djSetId)
    .as("entry_counts");
  const rows = await db
    .select({
      id: djSets.id,
      displayTitle: djSets.displayTitle,
      visibility: djSets.visibility,
      updatedAt: djSets.updatedAt,
      n: entryCounts.n,
    })
    .from(djSets)
    .leftJoin(entryCounts, eq(entryCounts.djSetId, djSets.id))
    .where(
      and(
        options.status ? eq(djSets.visibility, options.status) : undefined,
        q
          ? or(
              sql`${djSets.displayTitleNormalized} LIKE ${`%${q}%`}`,
              sql`EXISTS (SELECT 1 FROM dj_set_artists d JOIN artists a ON a.id = d.artist_id WHERE d.dj_set_id = ${djSets.id} AND a.name_normalized LIKE ${`%${q}%`})`,
            )
          : undefined,
      ),
    )
    .orderBy(desc(djSets.updatedAt), desc(djSets.id))
    .offset((page - 1) * SET_LIST_PAGE_SIZE)
    .limit(SET_LIST_PAGE_SIZE + 1);
  const items = rows
    .slice(0, SET_LIST_PAGE_SIZE)
    .map((row) => ({ ...row, entryCount: Number(row.n ?? 0) }));
  return Object.assign(items, { hasMore: rows.length > SET_LIST_PAGE_SIZE });
}

/* ---------- Changes accepted by a moderator ---------- */

export type EntryChange = {
  kind: "correction" | "missing_track" | "identification";
  /** Current id of the row; rows are rewritten on save, so position + snapshot are the fallback. */
  entryId: string | null;
  position: number | null;
  snapshot: string | null;
  startSeconds: number | null;
  artist: string;
  title: string;
  version: string | null;
};

/** "artist|title|version|seconds" — how a row looked when a submission was made. */
export function entrySnapshot(entry: {
  rawArtist: string | null;
  rawTitle: string | null;
  rawVersion: string | null;
  startSeconds: number | null;
}): string {
  return [
    entry.rawArtist ?? "",
    entry.rawTitle ?? "",
    entry.rawVersion ?? "",
    entry.startSeconds ?? "",
  ]
    .join("|")
    .slice(0, 700);
}

/**
 * Applies an accepted community submission: the row gets the checked artist and title and is
 * linked to its track (verified by the moderator). Official confirmation is never set here.
 */
export async function applyEntryChange(
  db: DbExecutor,
  setId: string,
  change: EntryChange,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const before = await dependants(db, setId);
  const track = await resolveTrack(db, {
    artist: change.artist,
    title: change.title,
    version: change.version,
  });
  const values = {
    rawArtist: change.artist,
    rawTitle: change.title,
    rawVersion: change.version,
    trackId: track.trackId,
    identification: "identified" as const,
  };

  if (change.kind === "missing_track") {
    const rows = await db
      .select({ position: tracklistEntries.position, startSeconds: tracklistEntries.startSeconds })
      .from(tracklistEntries)
      .where(eq(tracklistEntries.djSetId, setId))
      .orderBy(asc(tracklistEntries.position));
    const after =
      change.startSeconds === null
        ? undefined
        : rows.find(
            (row) => row.startSeconds !== null && row.startSeconds > (change.startSeconds ?? 0),
          );
    const position = after?.position ?? rows.length + 1;
    // Make room without breaking the (set, position) uniqueness: move up out of range, then back.
    await db
      .update(tracklistEntries)
      .set({ position: sql`${tracklistEntries.position} + 100000` })
      .where(and(eq(tracklistEntries.djSetId, setId), gte(tracklistEntries.position, position)));
    await db
      .update(tracklistEntries)
      .set({ position: sql`${tracklistEntries.position} - 99999` })
      .where(and(eq(tracklistEntries.djSetId, setId), gte(tracklistEntries.position, 100000)));
    await db.insert(tracklistEntries).values({
      djSetId: setId,
      position,
      startSeconds: change.startSeconds,
      ...values,
    });
  } else {
    let entryId = change.entryId;
    if (!entryId && change.position !== null) {
      const [row] = await db
        .select()
        .from(tracklistEntries)
        .where(
          and(eq(tracklistEntries.djSetId, setId), eq(tracklistEntries.position, change.position)),
        );
      if (row && entrySnapshot(row) === change.snapshot) entryId = row.id;
    }
    if (!entryId) {
      return {
        ok: false,
        message:
          "The tracklist has changed since this was submitted. Edit the set by hand instead.",
      };
    }
    await db
      .update(tracklistEntries)
      .set({
        ...values,
        ...(change.startSeconds !== null ? { startSeconds: change.startSeconds } : {}),
      })
      .where(and(eq(tracklistEntries.id, entryId), eq(tracklistEntries.djSetId, setId)));
  }
  await refreshCatalog(db, setId, before);
  return { ok: true };
}
