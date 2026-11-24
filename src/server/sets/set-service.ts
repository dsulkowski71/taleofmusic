import { and, asc, count, desc, eq, inArray, or, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  splitPerformers,
  type SaveSetInput,
  type SetFormValues,
} from "@/features/set-editor/schema";
import { formatTimestamp, parseTimestamp } from "@/features/set-editor/timestamps";
import { AppError } from "@/lib/errors";
import { normalizeName } from "@/lib/text/normalize";
import { RESERVED_SLUGS, slugify } from "@/lib/validation/common";
import {
  aliases,
  artists,
  djSetArtists,
  djSets,
  setSources,
  tracklistEntries,
} from "@/server/db/schema";
import type * as schema from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { createEntity, queueMatchCandidates } from "@/server/entities/registry";
import { resolveEntity, type ResolutionCandidate } from "@/server/entities/resolution";
import { refreshSetIndexability } from "@/server/sets/public-sets";

export type SaveResult =
  | { ok: true; setId: string; createdArtists: number; artistsToReview: number }
  | { ok: false; message: string; existingSetId?: string };

/** Finds a free slug: "base", then "base-2", "base-3"… */
async function uniqueSlug(db: DbExecutor, kind: "set" | "artist", base: string): Promise<string> {
  const cleaned = (base || "untitled").slice(0, 150);
  const root = RESERVED_SLUGS.has(cleaned) ? `${cleaned}-set` : cleaned;
  const pattern = `${root}-%`;
  const rows =
    kind === "set"
      ? await db
          .select({ slug: djSets.slug })
          .from(djSets)
          .where(or(eq(djSets.slug, root), sql`${djSets.slug} LIKE ${pattern}`))
      : await db
          .select({ slug: artists.slug })
          .from(artists)
          .where(or(eq(artists.slug, root), sql`${artists.slug} LIKE ${pattern}`));
  const taken = new Set(rows.map((row) => row.slug));
  if (!taken.has(root)) return root;
  for (let n = 2; n < 10_000; n += 1) {
    const candidate = `${root}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  throw new AppError("CONFLICT", "Could not find a free address for this record.");
}

/** Artists that could be meant by `name`: exact normalised name/alias, or sharing its first word. */
async function artistCandidates(db: DbExecutor, name: string): Promise<ResolutionCandidate[]> {
  const normalized = normalizeName(name);
  const firstWord = normalized.split(" ")[0] ?? normalized;
  const aliasMatches = db
    .select({ id: aliases.entityId })
    .from(aliases)
    .where(eq(aliases.nameNormalized, normalized));
  const rows = await db
    .select({ id: artists.id, name: artists.name })
    .from(artists)
    .where(
      or(
        eq(artists.nameNormalized, normalized),
        sql`${artists.nameNormalized} LIKE ${`${firstWord}%`}`,
        inArray(artists.id, aliasMatches),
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

/**
 * Links a performer name to an artist. Exact unique matches are linked; similar names create a
 * new draft artist AND a review item — nothing is merged automatically.
 */
async function resolvePerformer(
  db: DbExecutor,
  name: string,
): Promise<{ artistId: string; created: boolean; needsReview: boolean }> {
  const result = resolveEntity(name, await artistCandidates(db, name));
  if (result.decision === "link")
    return { artistId: result.entityId, created: false, needsReview: false };

  const id = await createEntity(db, "artist");
  await db.insert(artists).values({
    id,
    name: name.trim(),
    nameNormalized: normalizeName(name),
    slug: await uniqueSlug(db, "artist", slugify(name)),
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

function entryRows(setId: string, form: SetFormValues) {
  return form.entries.map((entry, index) => ({
    djSetId: setId,
    position: index + 1,
    startSeconds: entry.timestamp ? parseTimestamp(entry.timestamp) : null,
    rawArtist: entry.artist || null,
    rawTitle: entry.title || null,
    rawVersion: entry.version || null,
    // Never "identified": nothing from import or manual entry counts as confirmed.
    identification: entry.isId ? ("unidentified" as const) : ("proposed" as const),
    officiallyConfirmed: false,
  }));
}

async function replacePerformersAndEntries(db: DbExecutor, setId: string, form: SetFormValues) {
  let createdArtists = 0;
  let artistsToReview = 0;
  const seen = new Set<string>();
  await db.delete(djSetArtists).where(eq(djSetArtists.djSetId, setId));
  let position = 0;
  for (const name of splitPerformers(form.performers)) {
    const resolved = await resolvePerformer(db, name);
    if (resolved.created) createdArtists += 1;
    if (resolved.needsReview) artistsToReview += 1;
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
  const rows = entryRows(setId, form);
  if (rows.length > 0) await db.insert(tracklistEntries).values(rows);

  const tracklistStatus = rows.length === 0 ? "none" : "partial";
  await db.update(djSets).set({ tracklistStatus }).where(eq(djSets.id, setId));
  return { createdArtists, artistsToReview };
}

/** Creates a draft set from an import, or updates an existing set. One transaction. */
export async function saveSet(
  db: NodePgDatabase<typeof schema>,
  input: SaveSetInput,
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
      const stats = await replacePerformersAndEntries(tx, input.setId, form);
      // A published page may become thin (or rich enough) after an edit.
      await refreshSetIndexability(tx, input.setId);
      return { ok: true, setId: input.setId, ...stats };
    }

    const source = input.source;
    if (!source) return { ok: false, message: "Import a link before saving a new set." };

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

    const setId = await createEntity(tx, "dj_set");
    await tx.insert(djSets).values({
      id: setId,
      slug: await uniqueSlug(tx, "set", slugify(displayTitle)),
      ...values,
      durationSeconds: source.durationSeconds,
    });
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
  const [sources] = await db
    .select({ n: count() })
    .from(setSources)
    .where(eq(setSources.djSetId, setId));
  if (!performers?.n)
    return { ok: false, message: "Add at least one performer before publishing." };
  if (!sources?.n) return { ok: false, message: "A set needs a source before publishing." };

  await db
    .update(djSets)
    .set({ visibility: "published", publishedAt: set.publishedAt ?? new Date() })
    .where(eq(djSets.id, setId));
  // Indexed only when the page is good enough (see evaluateSetIndexability).
  await refreshSetIndexability(db, setId);
  return { ok: true };
}

/** Takes a set back to draft (also stops indexing). */
export async function unpublishSet(db: DbExecutor, setId: string): Promise<void> {
  await db
    .update(djSets)
    .set({ visibility: "draft", indexable: false })
    .where(eq(djSets.id, setId));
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
      entries: entries.map((entry) => ({
        timestamp: entry.startSeconds === null ? "" : formatTimestamp(entry.startSeconds),
        artist: entry.rawArtist ?? "",
        title: entry.rawTitle ?? "",
        version: entry.rawVersion ?? "",
        isId: entry.identification === "unidentified",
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
export async function listSets(db: DbExecutor, limit = 100): Promise<SetListItem[]> {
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
    .orderBy(desc(djSets.updatedAt))
    .limit(limit);
  return rows.map((row) => ({ ...row, entryCount: Number(row.n ?? 0) }));
}
