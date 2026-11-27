import { genreIn } from "@/server/genres/genres";
import { sql } from "drizzle-orm";
import { isAllowedThumbnail } from "@/features/dj-sets/seo";
import type { PlayableSet } from "@/features/player/types";
import type { DbExecutor } from "@/server/db/types";
import { summarizeSets } from "@/server/sets/public-sets";

export type IdCard = {
  /** For the Play button: the set's embeds (null when it can't be played here). */
  playable: PlayableSet | null;
  setId: string;
  setSlug: string;
  setTitle: string;
  position: number;
  startSeconds: number | null;
  thumbnailUrl: string | null;
  genres: string[];
  /** The named tracks around the ID ("Artist – Title"), which help people place it. */
  before: string | null;
  after: string | null;
  /** Suggestions waiting for a moderator. */
  suggestions: number;
  /** People asking what plays there: YouTube comments plus Ask too on this site. */
  asking: number;
};

/**
 * Open IDs of published sets for the home page, newest sets first, with what a listener
 * needs to recognise the track: the moment, the cover and the tracks around it.
 */
export async function idBoard(
  db: DbExecutor,
  limit = 9,
  options: { genre?: string } = {},
): Promise<{ cards: IdCard[]; total: number }> {
  try {
    return await loadIdBoard(db, limit, true, options.genre);
  } catch (error) {
    // Without the comment counts (e.g. before their table's migration) the board still shows.
    console.error("[id-board] falling back without comment counts", error);
    return loadIdBoard(db, limit, false, options.genre);
  }
}

/** ID Hunter's numbers: open IDs, IDs named in the last 7 days, guesses waiting. */
export async function hunterStats(
  db: DbExecutor,
): Promise<{ open: number; namedThisWeek: number; waiting: number }> {
  const { rows } = await db.execute<{ open: number; named: number; waiting: number }>(sql`
    SELECT
      (SELECT COUNT(*)::int FROM tracklist_entries e
        JOIN dj_sets s ON s.id = e.dj_set_id AND s.visibility = 'published'
        WHERE e.identification = 'unidentified') AS open,
      (SELECT COUNT(*)::int FROM submissions sub
        WHERE sub.kind = 'identification' AND sub.status = 'accepted'
          AND sub.updated_at > now() - interval '7 days') AS named,
      (SELECT COUNT(*)::int FROM submissions sub
        WHERE sub.kind = 'identification'
          AND sub.status IN ('submitted', 'under_review', 'needs_evidence')) AS waiting`);
  const row = rows[0];
  return { open: row?.open ?? 0, namedThisWeek: row?.named ?? 0, waiting: row?.waiting ?? 0 };
}

async function loadIdBoard(
  db: DbExecutor,
  limit: number,
  withComments: boolean,
  genre?: string,
): Promise<{ cards: IdCard[]; total: number }> {
  const inGenre = genre
    ? sql`AND EXISTS (SELECT 1 FROM set_genres g WHERE g.dj_set_id = s.id AND ${genreIn(sql`g.genre`, genre)})`
    : sql``;
  const [{ rows }, { rows: totalRows }] = await Promise.all([
    db.execute<{
      setId: string;
      setSlug: string;
      setTitle: string;
      position: number;
      startSeconds: number | null;
      thumbnailUrl: string | null;
      genres: string | null;
      before: string | null;
      after: string | null;
      suggestions: number;
      asking: number;
    }>(sql`
      SELECT s.id AS "setId", s.slug AS "setSlug", s.display_title AS "setTitle", e.position,
        e.start_seconds AS "startSeconds",
        (SELECT ss.thumbnail_url FROM set_sources ss
          WHERE ss.dj_set_id = s.id AND ss.thumbnail_url IS NOT NULL
          ORDER BY ss.created_at LIMIT 1) AS "thumbnailUrl",
        (SELECT string_agg(g.genre, ',') FROM set_genres g WHERE g.dj_set_id = s.id) AS genres,
        (SELECT NULLIF(concat_ws(' – ', p.raw_artist, p.raw_title), '') FROM tracklist_entries p
          WHERE p.dj_set_id = s.id AND p.position = e.position - 1
            AND p.identification <> 'unidentified') AS before,
        (SELECT NULLIF(concat_ws(' – ', n.raw_artist, n.raw_title), '') FROM tracklist_entries n
          WHERE n.dj_set_id = s.id AND n.position = e.position + 1
            AND n.identification <> 'unidentified') AS after,
        (SELECT COUNT(*)::int FROM submissions sub
          WHERE sub.dj_set_id = s.id AND sub.target_position = e.position
            AND sub.kind = 'identification'
            AND sub.status IN ('submitted', 'under_review', 'needs_evidence')) AS suggestions,
        ${
          withComments
            ? sql`COALESCE((SELECT SUM(m.asked)::int FROM set_moments m
          WHERE m.dj_set_id = s.id AND e.start_seconds IS NOT NULL
            AND m.seconds >= e.start_seconds
            AND m.seconds < COALESCE((SELECT MIN(n.start_seconds) FROM tracklist_entries n
              WHERE n.dj_set_id = s.id AND n.start_seconds > e.start_seconds), 2147483647)), 0)
          + COALESCE((SELECT r.asks FROM id_requests r
              WHERE r.dj_set_id = s.id AND r.position = e.position), 0)`
            : sql`0`
        } AS asking
      FROM tracklist_entries e
      JOIN dj_sets s ON s.id = e.dj_set_id AND s.visibility = 'published'
      WHERE e.identification = 'unidentified' ${inGenre}
      -- Most wanted first: the IDs people ask about (comments and Ask too).
      ORDER BY asking DESC, s.published_at DESC NULLS LAST, e.position
      LIMIT ${limit}`),
    db.execute<{ n: number }>(sql`
      SELECT COUNT(*)::int AS n FROM tracklist_entries e
      JOIN dj_sets s ON s.id = e.dj_set_id AND s.visibility = 'published'
      WHERE e.identification = 'unidentified' ${inGenre}`),
  ]);
  const summaries = await summarizeSets(db, [...new Set(rows.map((row) => row.setId))]);
  const playable = new Map(summaries.map((set) => [set.slug, set.playable ?? null]));
  return {
    total: totalRows[0]?.n ?? 0,
    cards: rows.map((row) => ({
      ...row,
      playable: playable.get(row.setSlug) ?? null,
      thumbnailUrl: isAllowedThumbnail(row.thumbnailUrl) ? row.thumbnailUrl : null,
      genres: row.genres ? row.genres.split(",") : [],
    })),
  };
}
