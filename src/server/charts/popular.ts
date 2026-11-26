import { inArray, sql } from "drizzle-orm";
import { djSets } from "@/server/db/schema";
import type { PlayableSet } from "@/features/player/types";
import type { DbExecutor } from "@/server/db/types";
import { summarizeSets } from "@/server/sets/public-sets";

export type PopularTrack = {
  trackSlug: string;
  label: string;
  /** Listens on this site in the last 7 days (0 when the list falls back to DJ support). */
  plays: number;
  set: PlayableSet;
  setTitle: string;
  seconds: number;
  endSeconds: number | null;
};

type Row = {
  track_id: string;
  slug: string;
  title: string;
  version: string | null;
  artist: string | null;
  set_id: string;
  seconds: number;
  end_seconds: number | null;
  score: number;
};

/**
 * "Popular this week": the tracks people listened to most on the site in the last 7 days, each
 * with the moment of a set to play it from. While there are few listens, it is topped up with the
 * tracks DJs played most in sets published in the last 30 days.
 */
export async function popularThisWeek(
  db: DbExecutor,
  limit = 12,
): Promise<{
  tracks: PopularTrack[];
  byListens: boolean;
}> {
  const momentOf = (scoreSql: ReturnType<typeof sql>, extra: ReturnType<typeof sql>) => sql`
    WITH scored AS (${scoreSql}),
    best AS (
      SELECT DISTINCT ON (sc.track_id) sc.track_id, e.dj_set_id AS set_id,
        e.start_seconds AS seconds, e.raw_artist AS artist, sc.score,
        (SELECT MIN(n.start_seconds) FROM tracklist_entries n
          WHERE n.dj_set_id = e.dj_set_id AND n.start_seconds > e.start_seconds) AS end_seconds
      FROM scored sc
      JOIN tracklist_entries e ON e.track_id = sc.track_id AND e.start_seconds IS NOT NULL
        AND e.identification <> 'unidentified'
      JOIN dj_sets s ON s.id = e.dj_set_id AND s.visibility = 'published'
      WHERE EXISTS (SELECT 1 FROM set_sources src WHERE src.dj_set_id = s.id)
      ${extra}
      ORDER BY sc.track_id, COALESCE(sc.moment_plays, 0) DESC, s.published_at DESC
    )
    SELECT b.track_id, t.slug, t.title, t.version, b.artist, b.set_id, b.seconds,
      b.end_seconds, b.score
    FROM best b JOIN tracks t ON t.id = b.track_id AND t.visibility = 'published'
    ORDER BY b.score DESC, t.title
    LIMIT ${limit}`;

  const listened = await db.execute<Row>(
    momentOf(
      sql`SELECT e.track_id, SUM(p.plays)::int AS score, NULL::int AS moment_plays
        FROM moment_plays p
        JOIN tracklist_entries e ON e.dj_set_id = p.dj_set_id AND e.position = p.position
        WHERE p.day > CURRENT_DATE - 7 AND e.track_id IS NOT NULL
        GROUP BY e.track_id`,
      sql``,
    ),
  );
  let rows = listened.rows;
  const byListens = rows.length >= Math.min(5, limit);
  if (rows.length < limit) {
    const supported = await db.execute<Row>(
      momentOf(
        sql`SELECT e.track_id, (COUNT(DISTINCT s.id) * -1)::int AS score, NULL::int AS moment_plays
          FROM tracklist_entries e
          JOIN dj_sets s ON s.id = e.dj_set_id AND s.visibility = 'published'
            AND s.published_at > now() - interval '30 days'
          WHERE e.track_id IS NOT NULL AND e.identification <> 'unidentified'
          GROUP BY e.track_id`,
        sql``,
      ),
    );
    const seen = new Set(rows.map((r) => r.track_id));
    // DJ support ranks after real listens (negative scores sort below).
    const extra = supported.rows
      .filter((r) => !seen.has(r.track_id))
      .sort((a, b) => a.score - b.score)
      .map((r) => ({ ...r, score: 0 }));
    rows = [...rows, ...extra].slice(0, limit);
  }

  const summaries = await summarizeSets(db, [...new Set(rows.map((r) => r.set_id))]);
  const setById = new Map<string, (typeof summaries)[number]>();
  const setIds = [...new Set(rows.map((r) => r.set_id))];
  const ids =
    setIds.length > 0
      ? await db
          .select({ id: djSets.id, slug: djSets.slug })
          .from(djSets)
          .where(inArray(djSets.id, setIds))
      : [];
  for (const { id, slug } of ids) {
    const summary = summaries.find((s) => s.slug === slug);
    if (summary) setById.set(id, summary);
  }
  const tracks: PopularTrack[] = [];
  for (const row of rows) {
    const summary = setById.get(row.set_id);
    if (!summary?.playable) continue;
    tracks.push({
      trackSlug: row.slug,
      label: `${row.artist ? `${row.artist} – ` : ""}${row.title}${row.version ? ` (${row.version})` : ""}`,
      plays: Math.max(0, row.score),
      set: summary.playable,
      setTitle: summary.displayTitle,
      seconds: Number(row.seconds),
      endSeconds: row.end_seconds === null ? null : Number(row.end_seconds),
    });
  }
  return { tracks, byListens };
}
