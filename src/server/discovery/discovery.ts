import { and, asc, eq, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { previewToEditor } from "@/features/set-editor/from-preview";
import { setFormSchema } from "@/features/set-editor/schema";
import type { Database } from "@/server/db/client";
import { foundSets, setSources, watchSources } from "@/server/db/schema";
import { autofillPreview } from "@/server/import/autofill";
import { adapters, importFromUrl } from "@/server/import/import-service";
import { parseSetUrl } from "@/features/dj-sets/platforms";
import { publishSet, saveSet } from "@/server/sets/set-service";
import { latestUploads, ListingError, youtubeLengths, type Upload } from "./listing";
import {
  firstReadAt,
  MIN_SET_SECONDS,
  CHANNEL_CHECK_HOURS,
  MAX_CHECKS,
  MIN_NAMED,
  MIN_TRACKLIST,
  notASetReason,
  RECHECK_DAYS,
} from "./rules";

export { notASetReason };

export type DiscoveryDeps = { fetchEnabled: boolean; youtubeApiKey?: string };

export type DiscoveryReport = {
  sourcesChecked: number;
  found: number;
  withTracklist: number;
  published: number;
  waiting: number;
  skipped: number;
  errors: string[];
};

/** Platform id of an upload from its link alone (YouTube video id, Mixcloud user/show…). */
function externalIdOf(
  url: string,
): { platform: "youtube" | "soundcloud" | "mixcloud"; id: string } | null {
  const parsed = parseSetUrl(url);
  if (!parsed.ok) return null;
  const id = adapters[parsed.platform].externalIdFromUrl(new URL(parsed.url));
  return id ? { platform: parsed.platform, id } : null;
}

/**
 * Reads one upload: its tracklist decides. With a tracklist it becomes a set (published when
 * the channel is trusted, else a draft for review); without one it waits and is checked again.
 */
async function processUpload(
  db: Database,
  row: {
    id: string;
    url: string;
    checks: number;
    autoPublish: boolean;
    channelArtist?: string | null;
    channelFestival?: string | null;
  },
  deps: DiscoveryDeps,
  report: DiscoveryReport,
) {
  const now = new Date();
  const outcome = await importFromUrl(row.url, deps);
  if (!outcome.ok) {
    await db
      .update(foundSets)
      .set({ status: "skipped", reason: outcome.message, checkedAt: now, checks: row.checks + 1 })
      .where(eq(foundSets.id, row.id));
    report.skipped += 1;
    return;
  }
  const { source, proposals } = outcome.preview;
  const titleReason = notASetReason({
    title: source.title ?? "",
    durationSeconds: source.durationSeconds,
  });
  const named = proposals.filter((p) => p.artist && p.title && p.identification !== "unidentified");
  const base = {
    title: source.title?.slice(0, 500) ?? null,
    tracks: proposals.length,
    namedTracks: named.length,
    checkedAt: now,
    checks: row.checks + 1,
  };
  if (titleReason) {
    await db
      .update(foundSets)
      .set({ ...base, status: "skipped", reason: titleReason })
      .where(eq(foundSets.id, row.id));
    report.skipped += 1;
    return;
  }
  if (proposals.length < MIN_TRACKLIST || named.length < MIN_NAMED) {
    const gaveUp = row.checks + 1 >= MAX_CHECKS;
    await db
      .update(foundSets)
      .set({
        ...base,
        status: "waiting",
        reason: gaveUp
          ? "No tracklist after several checks"
          : `No tracklist yet (${named.length} named tracks found)`,
      })
      .where(eq(foundSets.id, row.id));
    report.waiting += 1;
    return;
  }

  const created = await createSet(
    db,
    outcome.preview,
    row.autoPublish,
    row.channelArtist,
    row.channelFestival,
  );
  await db
    .update(foundSets)
    .set({
      ...base,
      status: created.status,
      reason: created.reason,
      djSetId: created.setId,
    })
    .where(eq(foundSets.id, row.id));
  report.withTracklist += 1;
  if (created.status === "published") report.published += 1;
}

type Preview = Extract<Awaited<ReturnType<typeof importFromUrl>>, { ok: true }>["preview"];

/** Saves the set like a member's suggestion; publishes it when asked to. */
async function createSet(
  db: Database,
  preview: Preview,
  publish: boolean,
  channelArtist: string | null = null,
  channelFestival: string | null = null,
): Promise<{
  status: "draft" | "published" | "skipped";
  reason: string | null;
  setId: string | null;
}> {
  // A festival's own channel names the festival: "FANTASM GROOVE @ VERKNIPT CROATIA" is Verknipt.
  const filled = await autofillPreview(db, preview, "", { channelArtist, channelFestival });
  const { source, form } = previewToEditor(filled);
  const checked = setFormSchema.safeParse(form);
  if (!checked.success) {
    return { status: "skipped", reason: "Couldn't read the set's details", setId: null };
  }
  const saved = await saveSet(db, { form: checked.data, source });
  if (!saved.ok) {
    return {
      status: "skipped",
      reason: saved.message ?? "Couldn't save",
      setId: saved.existingSetId ?? null,
    };
  }
  if (publish) {
    const published = await publishSet(db, saved.setId);
    if (published.ok) return { status: "published", reason: null, setId: saved.setId };
    return { status: "draft", reason: published.message ?? null, setId: saved.setId };
  }
  return { status: "draft", reason: null, setId: saved.setId };
}

/**
 * One round: lists the newest uploads of the sources checked longest ago, remembers the new ones,
 * then reads a limited number of uploads (new ones first, then waiting ones due for a recheck).
 */
/** Biggest names first: festivals, then DJs' own channels, event series, clubs, radio, labels. */
const KIND_PRIORITY = sql`CASE ${watchSources.kind}
  WHEN 'festival' THEN 0 WHEN 'dj' THEN 1 WHEN 'series' THEN 2 WHEN 'club' THEN 3
  WHEN 'radio_show' THEN 4 WHEN 'radio_station' THEN 5 WHEN 'label' THEN 6 ELSE 7 END`;

/**
 * Brings back older uploads set aside earlier, a few per run (festivals and DJs first), so the
 * catalogue keeps growing at a pace the shared hosting can take.
 */
export async function reviveOlderUploads(db: Database, perRun = 8): Promise<number> {
  const { rowCount } = await db.execute(sql`
    UPDATE found_sets SET status = 'new', reason = NULL, read_after = now()
    WHERE id IN (
      SELECT f.id FROM found_sets f JOIN watch_sources w ON w.id = f.source_id AND w.active = true
      WHERE f.status = 'skipped' AND f.reason = ${OLDER_UPLOAD}
      ORDER BY CASE w.kind WHEN 'festival' THEN 0 WHEN 'dj' THEN 1 WHEN 'series' THEN 2
        WHEN 'club' THEN 3 WHEN 'radio_show' THEN 4 ELSE 5 END, f.found_at DESC
      LIMIT ${perRun})`);
  return rowCount ?? 0;
}

/** Reason kept on uploads published before their channel was added: only new sets come in. */
export const OLDER_UPLOAD =
  "Older upload: only sets published after the channel was added come in.";

export async function runDiscovery(
  db: Database,
  deps: DiscoveryDeps,
  limits: {
    sources?: number;
    uploads?: number;
    sourceId?: string;
    seconds?: number;
    parallel?: number;
  } = {},
): Promise<DiscoveryReport> {
  // Stops starting new work after this long, so the request finishes before the host cuts it.
  const deadline = Date.now() + (limits.seconds ?? 40) * 1000;
  const report: DiscoveryReport = {
    sourcesChecked: 0,
    found: 0,
    withTracklist: 0,
    published: 0,
    waiting: 0,
    skipped: 0,
    errors: [],
  };
  if (!deps.fetchEnabled) {
    report.errors.push("Loading from platforms is switched off.");
    return report;
  }

  const sources = await db
    .select()
    .from(watchSources)
    .where(
      limits.sourceId
        ? eq(watchSources.id, limits.sourceId)
        : and(
            eq(watchSources.active, true),
            or(
              isNull(watchSources.lastCheckedAt),
              lt(
                watchSources.lastCheckedAt,
                // An hour of slack: scheduled runs don't start on the minute.
                sql`now() - make_interval(hours => ${CHANNEL_CHECK_HOURS - 1})`,
              ),
            ),
          ),
    )
    .orderBy(KIND_PRIORITY, sql`${watchSources.lastCheckedAt} ASC NULLS FIRST`)
    .limit(limits.sources ?? 25);

  for (const source of sources) {
    if (Date.now() > deadline) break;
    report.sourcesChecked += 1;
    let uploads: Upload[] = [];
    let error: string | null = null;
    try {
      // Only new uploads count: the latest 15 are enough to see what came out since last time.
      uploads = await latestUploads(source, { youtubeApiKey: deps.youtubeApiKey }, 15);
    } catch (e) {
      error = e instanceof ListingError ? e.message : "Couldn't read this source right now.";
      if (!(e instanceof ListingError)) console.error("[discovery] listing", e);
      report.errors.push(`${source.label}: ${error}`);
    }
    await db
      .update(watchSources)
      .set({ lastCheckedAt: new Date(), lastError: error })
      .where(eq(watchSources.id, source.id));

    const candidates = uploads
      .map((upload) => ({ upload, key: externalIdOf(upload.url) }))
      .filter((c): c is { upload: Upload; key: NonNullable<typeof c.key> } => c.key !== null);
    if (candidates.length === 0) continue;
    // Already in the catalogue: nothing to do.
    const known = await db
      .select({ externalId: setSources.externalId })
      .from(setSources)
      .where(
        inArray(
          setSources.externalId,
          candidates.map((c) => c.key.id),
        ),
      );
    const knownIds = new Set(known.map((k) => k.externalId));
    for (const { upload, key } of candidates) {
      if (knownIds.has(key.id)) continue;
      // Uploads from before the channel was added (or with no date) are not taken in.
      const isNew = upload.publishedAt !== null && upload.publishedAt >= source.createdAt;
      const skip = isNew ? notASetReason(upload) : OLDER_UPLOAD;
      if (isNew && !skip) {
        // Put back an upload that an earlier cleanup set aside as old.
        const revived = await db
          .update(foundSets)
          .set({ status: "new", reason: null, readAfter: firstReadAt(upload.publishedAt) })
          .where(
            and(
              eq(foundSets.platform, key.platform),
              eq(foundSets.externalId, key.id),
              eq(foundSets.reason, OLDER_UPLOAD),
            ),
          )
          .returning({ id: foundSets.id });
        if (revived.length > 0) {
          report.found += 1;
          continue;
        }
      }
      const inserted = await db
        .insert(foundSets)
        .values({
          sourceId: source.id,
          platform: key.platform,
          externalId: key.id,
          url: upload.url,
          title: upload.title.slice(0, 500),
          status: skip ? "skipped" : "new",
          reason: skip,
          readAfter: firstReadAt(upload.publishedAt),
        })
        .onConflictDoNothing()
        .returning({ id: foundSets.id });
      if (inserted.length > 0) report.found += 1;
    }
  }

  if (!limits.sourceId) await skipShortYoutube(db, deps);

  // Read uploads: new ones, then waiting ones due for another look.
  const due = await db
    .select({
      id: foundSets.id,
      url: foundSets.url,
      checks: foundSets.checks,
      autoPublish: watchSources.autoPublish,
      kind: watchSources.kind,
      label: watchSources.label,
    })
    .from(foundSets)
    .leftJoin(watchSources, eq(watchSources.id, foundSets.sourceId))
    .where(
      and(
        limits.sourceId ? eq(foundSets.sourceId, limits.sourceId) : undefined,
        or(
          and(eq(foundSets.status, "new"), lte(foundSets.readAfter, sql`now()`)),
          and(
            eq(foundSets.status, "waiting"),
            lt(foundSets.checks, MAX_CHECKS),
            lte(foundSets.checkedAt, sql`now() - make_interval(hours => ${RECHECK_DAYS * 24 - 1})`),
          ),
        ),
      ),
    )
    .orderBy(asc(foundSets.checks), KIND_PRIORITY, asc(foundSets.foundAt))
    .limit(limits.uploads ?? 20);

  // A few at a time: most of the wait is the platforms answering.
  let next = 0;
  const worker = async () => {
    while (next < due.length && Date.now() <= deadline) {
      const row = due[next++]!;
      try {
        await processUpload(
          db,
          {
            ...row,
            autoPublish: row.autoPublish ?? false,
            channelArtist: row.kind === "dj" ? row.label : null,
            channelFestival: row.kind === "festival" ? row.label : null,
          },
          deps,
          report,
        );
      } catch (e) {
        console.error("[discovery] upload", e);
        report.errors.push(`${row.url}: couldn't be read`);
        await db
          .update(foundSets)
          .set({ checkedAt: new Date(), checks: row.checks + 1, reason: "Couldn't be read" })
          .where(eq(foundSets.id, row.id));
      }
    }
  };
  await Promise.all(Array.from({ length: limits.parallel ?? 3 }, worker));
  return report;
}

/** Admin: makes a set from a waiting upload anyway (published, but not indexed: thin tracklist). */
export async function addWithoutTracklist(
  db: Database,
  foundId: string,
  deps: DiscoveryDeps,
): Promise<{ ok: boolean; message: string; setId?: string }> {
  const [row] = await db.select().from(foundSets).where(eq(foundSets.id, foundId));
  if (!row) return { ok: false, message: "This upload is no longer on the list." };
  const outcome = await importFromUrl(row.url, deps);
  if (!outcome.ok) return { ok: false, message: outcome.message };
  const created = await createSet(db, outcome.preview, false);
  await db
    .update(foundSets)
    .set({ status: created.status, reason: created.reason, djSetId: created.setId })
    .where(eq(foundSets.id, row.id));
  return created.setId
    ? { ok: true, message: "Saved as a draft.", setId: created.setId }
    : { ok: false, message: created.reason ?? "Couldn't save." };
}

/** YouTube texts may be kept 30 days: older found uploads keep only their link and status. */
export async function purgeFoundTitles(db: Database): Promise<number> {
  const rows = await db
    .update(foundSets)
    .set({ title: null })
    .where(
      and(
        lt(foundSets.foundAt, sql`now() - interval '30 days'`),
        sql`${foundSets.title} IS NOT NULL`,
      ),
    )
    .returning({ id: foundSets.id });
  return rows.length;
}

/** Admin: reads one upload again right now (e.g. a tracklist was just posted). */
export async function recheckFound(
  db: Database,
  foundId: string,
  deps: DiscoveryDeps,
): Promise<DiscoveryReport> {
  const report: DiscoveryReport = {
    sourcesChecked: 0,
    found: 0,
    withTracklist: 0,
    published: 0,
    waiting: 0,
    skipped: 0,
    errors: [],
  };
  const [row] = await db
    .select({
      id: foundSets.id,
      url: foundSets.url,
      autoPublish: watchSources.autoPublish,
    })
    .from(foundSets)
    .leftJoin(watchSources, eq(watchSources.id, foundSets.sourceId))
    .where(eq(foundSets.id, foundId));
  if (!row) return report;
  // A manual check doesn't use up the automatic ones.
  await processUpload(
    db,
    { ...row, checks: 0, autoPublish: row.autoPublish ?? false },
    deps,
    report,
  );
  return report;
}

/**
 * YouTube uploads found before their length was known: their lengths in batches of 50 (one quota
 * unit each), and clips under 30 minutes skipped without reading them one by one.
 */
async function skipShortYoutube(db: Database, deps: DiscoveryDeps, limit = 500) {
  if (!deps.youtubeApiKey) return;
  const rows = await db
    .select({ id: foundSets.id, externalId: foundSets.externalId })
    .from(foundSets)
    .where(
      and(
        eq(foundSets.status, "new"),
        eq(foundSets.platform, "youtube"),
        isNull(foundSets.reason),
        eq(foundSets.checks, 0),
      ),
    )
    .limit(limit);
  for (let i = 0; i < rows.length; i += 50) {
    const batch = rows.slice(i, i + 50);
    let lengths: Map<string, number>;
    try {
      lengths = await youtubeLengths(
        batch.map((r) => r.externalId),
        deps.youtubeApiKey,
      );
    } catch {
      return;
    }
    const short = batch.filter((r) => (lengths.get(r.externalId) ?? Infinity) < MIN_SET_SECONDS);
    const known = batch.filter((r) => lengths.has(r.externalId) && !short.includes(r));
    if (short.length > 0) {
      await db
        .update(foundSets)
        .set({ status: "skipped", reason: "Shorter than 30 minutes", checkedAt: new Date() })
        .where(
          inArray(
            foundSets.id,
            short.map((r) => r.id),
          ),
        );
    }
    if (known.length > 0) {
      // Marked so the next run doesn't ask again.
      await db
        .update(foundSets)
        .set({ reason: "Long enough to be a set" })
        .where(
          inArray(
            foundSets.id,
            known.map((r) => r.id),
          ),
        );
    }
  }
}
