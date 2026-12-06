import { and, eq, isNull, sql } from "drizzle-orm";
import type { DbExecutor } from "@/server/db/types";
import { djSets } from "@/server/db/schema";

/**
 * Opening the site to search engines gradually: a set page may be indexed only once it has been
 * released, the best sets first (most named tracks with times): FIRST_BATCH on the first day,
 * then DAILY a day. Artist, track, festival and show pages follow from the released sets.
 * Switched off since December 2026 (owner's decision): every page that meets the quality rules is
 * indexed as soon as it is on the site. INDEX_GRADUAL=on brings the gradual opening back.
 */
export const FIRST_BATCH = 300;
export const DAILY = 75;

export const gradualIndexing = () => process.env.INDEX_GRADUAL === "on";

let columnReady = false;

/** True once the migration that adds dj_sets.index_released_at has been applied. */
export async function releaseColumnReady(db: DbExecutor): Promise<boolean> {
  if (columnReady) return true;
  const { rows } = await db.execute<{ ok: boolean }>(sql`
    SELECT EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_name = 'dj_sets' AND column_name = 'index_released_at') AS ok`);
  columnReady = Boolean(rows[0]?.ok);
  return columnReady;
}

/** Whether this set may be indexed now (released, or gradual opening switched off). */
export async function isReleased(db: DbExecutor, setId: string): Promise<boolean> {
  if (!gradualIndexing()) return true;
  if (!(await releaseColumnReady(db))) return false;
  const [row] = await db
    .select({ at: djSets.indexReleasedAt })
    .from(djSets)
    .where(eq(djSets.id, setId));
  return Boolean(row?.at);
}

/**
 * Picks today's sets to release: published, not released yet, with at least `minNamed` named
 * tracks, the most named (and timed) first. Returns their ids (the caller refreshes the pages).
 */
export async function pickSetsToRelease(db: DbExecutor, minNamed = 10): Promise<string[]> {
  if (!(await releaseColumnReady(db))) return [];
  if (!gradualIndexing()) {
    // No queue: sets still waiting from the gradual opening are let in now, a few a run (each
    // one refreshes its artist, track and festival pages; the caller marks each one when done
    // with markReleased). The 6 Dec 08:50–09:10 UTC rows were marked once without the refresh.
    const { rows } = await db.execute<{ id: string }>(sql`
      SELECT id FROM dj_sets
      WHERE visibility = 'published' AND (index_released_at IS NULL
        OR index_released_at BETWEEN '2026-12-06T08:50:00Z' AND '2026-12-06T09:10:00Z')
      ORDER BY published_at ASC LIMIT 40`);
    return rows.map((r) => r.id);
  }
  // Sets indexed before the gradual opening count as released.
  await db.execute(sql`
    UPDATE dj_sets SET index_released_at = now()
    WHERE indexable = true AND index_released_at IS NULL`);
  const { rows: done } = await db.execute<{ first: string | null; today: number }>(sql`
    SELECT MIN(index_released_at)::text AS first,
      COUNT(*) FILTER (WHERE index_released_at > now() - interval '24 hours')::int AS today
    FROM dj_sets`);
  const first = done[0]?.first ? new Date(done[0].first) : null;
  const firstDay = !first || Date.now() - first.getTime() < 24 * 3600_000;
  // At most 40 a run: each release refreshes many pages.
  const allowance = Math.min(40, (firstDay ? FIRST_BATCH : DAILY) - (done[0]?.today ?? 0));
  if (allowance <= 0) return [];
  const { rows } = await db.execute<{ id: string }>(sql`
    SELECT s.id FROM dj_sets s
    JOIN LATERAL (
      SELECT COUNT(*) FILTER (WHERE e.raw_artist IS NOT NULL AND e.raw_title IS NOT NULL
          AND e.identification <> 'unidentified') AS named,
        COUNT(*) FILTER (WHERE e.start_seconds IS NOT NULL) AS timed
      FROM tracklist_entries e WHERE e.dj_set_id = s.id
    ) q ON true
    WHERE s.visibility = 'published' AND s.index_released_at IS NULL AND q.named >= ${minNamed}
    ORDER BY q.named DESC, q.timed DESC, s.published_at ASC
    LIMIT ${allowance}`);
  if (rows.length === 0) return [];
  for (const { id } of rows) {
    await db
      .update(djSets)
      .set({ indexReleasedAt: new Date() })
      .where(and(eq(djSets.id, id), isNull(djSets.indexReleasedAt)));
  }
  return rows.map((r) => r.id);
}

/** Marks a set as let into search engines (after its pages were refreshed). */
export async function markReleased(db: DbExecutor, id: string): Promise<void> {
  await db.update(djSets).set({ indexReleasedAt: new Date() }).where(eq(djSets.id, id));
}
