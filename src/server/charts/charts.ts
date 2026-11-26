import { sql } from "drizzle-orm";
import type { DjSetSummary } from "@/features/dj-sets/types";
import type { DbExecutor } from "@/server/db/types";
import { summarizeSets } from "@/server/sets/public-sets";

/**
 * Charts computed from published data only: what appears in published sets, what the
 * community identified. Nothing here is estimated — every number is a count of real rows.
 * Plays are counted without cookies; likes need an account and at least three members.
 */

export type ChartTrack = {
  slug: string;
  title: string;
  version: string | null;
  artists: string | null;
  sets: number;
};
export type ChartArtist = { slug: string; name: string; sets: number };
export type ChartId = {
  setSlug: string;
  setTitle: string;
  position: number;
  startSeconds: number | null;
  suggestions: number;
  votes: number;
};
export type ChartIdentified = {
  setSlug: string;
  setTitle: string;
  position: number | null;
  artist: string;
  title: string;
  identifiedAt: Date;
};
export type ChartContributor = { name: string; profileSlug: string | null; accepted: number };

/** A published set that wasn't merged into another one. */
const LIVE_SET = sql.raw(`s.visibility = 'published'
  AND NOT EXISTS (SELECT 1 FROM entities e WHERE e.id = s.id AND e.merged_into_id IS NOT NULL)`);

/**
 * Tracks played in the most published sets (identified rows only). With `sinceDays`, only
 * sets published in that window count — "trending".
 */
export async function topTracks(
  db: DbExecutor,
  options: { limit?: number; sinceDays?: number; mashups?: boolean } = {},
): Promise<ChartTrack[]> {
  const limit = Math.min(Math.max(options.limit ?? 10, 1), 100);
  const since = options.sinceDays
    ? sql`AND s.published_at >= now() - make_interval(days => ${options.sinceDays})`
    : sql``;
  // "Top mashup tracks": only rows the DJ played as part of a mashup.
  const style = options.mashups ? sql`AND te.play_style = 'mashup'` : sql``;
  const result = await db.execute<ChartTrack>(sql`
    SELECT t.slug, t.title, t.version,
      (SELECT string_agg(a.name, ', ' ORDER BY ta.position)
         FROM track_artists ta JOIN artists a ON a.id = ta.artist_id
        WHERE ta.track_id = t.id AND ta.role = 'main') AS artists,
      COUNT(DISTINCT s.id)::int AS sets
    FROM tracklist_entries te
    JOIN tracks t ON t.id = te.track_id
    JOIN dj_sets s ON s.id = te.dj_set_id
    WHERE te.identification = 'identified' AND t.visibility = 'published' AND ${LIVE_SET} ${since} ${style}
    GROUP BY t.id
    ORDER BY sets DESC, t.title_normalized ASC
    LIMIT ${limit}`);
  return result.rows;
}

/** Artists with the most published sets as performer. */
export async function topArtists(db: DbExecutor, limit = 10): Promise<ChartArtist[]> {
  const result = await db.execute<ChartArtist>(sql`
    SELECT a.slug, a.name, COUNT(DISTINCT s.id)::int AS sets
    FROM dj_set_artists d
    JOIN artists a ON a.id = d.artist_id
    JOIN dj_sets s ON s.id = d.dj_set_id
    WHERE a.visibility = 'published' AND ${LIVE_SET}
    GROUP BY a.id
    ORDER BY sets DESC, a.name_normalized ASC
    LIMIT ${Math.min(Math.max(limit, 1), 100)}`);
  return result.rows;
}

/** Unidentified tracks with the most open ID suggestions and votes on them. */
export async function mostWantedIds(db: DbExecutor, limit = 10): Promise<ChartId[]> {
  const result = await db.execute<ChartId>(sql`
    SELECT s.slug AS "setSlug", s.display_title AS "setTitle", te.position,
      te.start_seconds AS "startSeconds",
      COUNT(DISTINCT sub.id)::int AS suggestions,
      COUNT(v.user_id)::int AS votes
    FROM tracklist_entries te
    JOIN dj_sets s ON s.id = te.dj_set_id
    JOIN submissions sub ON sub.dj_set_id = s.id AND sub.target_position = te.position
      AND sub.kind = 'identification' AND sub.status IN ('submitted', 'under_review', 'needs_evidence')
    LEFT JOIN submission_votes v ON v.submission_id = sub.id
    WHERE te.identification = 'unidentified' AND ${LIVE_SET}
    GROUP BY s.id, te.id
    ORDER BY suggestions DESC, votes DESC, s.published_at DESC
    LIMIT ${Math.min(Math.max(limit, 1), 100)}`);
  return result.rows;
}

/** IDs the community named most recently (accepted by a moderator). */
export async function recentlyIdentified(db: DbExecutor, limit = 10): Promise<ChartIdentified[]> {
  const result = await db.execute<ChartIdentified & { identifiedAt: string | Date }>(sql`
    SELECT s.slug AS "setSlug", s.display_title AS "setTitle", sub.target_position AS position,
      sub.proposed_artist AS artist, sub.proposed_title AS title, sub.updated_at AS "identifiedAt"
    FROM submissions sub
    JOIN dj_sets s ON s.id = sub.dj_set_id
    WHERE sub.kind = 'identification' AND sub.status = 'accepted' AND ${LIVE_SET}
    ORDER BY sub.updated_at DESC
    LIMIT ${Math.min(Math.max(limit, 1), 100)}`);
  return result.rows.map((row) => ({ ...row, identifiedAt: new Date(row.identifiedAt) }));
}

/**
 * Members with the most suggestions accepted in the last `days` days. Only members who turned
 * on their public profile are listed (by their display name).
 */
export async function topContributors(
  db: DbExecutor,
  options: { days?: number; limit?: number } = {},
): Promise<ChartContributor[]> {
  const days = Math.min(Math.max(options.days ?? 28, 1), 365);
  const result = await db.execute<ChartContributor>(sql`
    SELECT u.display_name AS name, u.profile_slug AS "profileSlug", COUNT(*)::int AS accepted
    FROM submissions sub
    JOIN users u ON u.id = sub.user_id
    WHERE sub.status = 'accepted' AND u.profile_public = true AND u.status = 'active'
      AND sub.updated_at >= now() - make_interval(days => ${days})
    GROUP BY u.id
    ORDER BY accepted DESC, u.display_name ASC
    LIMIT ${Math.min(Math.max(options.limit ?? 10, 1), 100)}`);
  return result.rows;
}

export type ChartSet = {
  id: string;
  slug: string;
  title: string;
  count: number;
  /** Cover, performers and embeds for the Play button (added by loadCharts). */
  summary?: DjSetSummary;
};

/** Likes must come from at least this many members before something is ranked. */
export const MIN_LIKES_FOR_CHART = 3;

/** Sets with the most plays (counted without cookies) in the last `days` days. */
export async function mostViewedSets(
  db: DbExecutor,
  options: { days?: number; limit?: number } = {},
): Promise<ChartSet[]> {
  const days = Math.min(Math.max(options.days ?? 30, 1), 365);
  const result = await db.execute<ChartSet>(sql`
    SELECT s.id, s.slug, s.display_title AS title, SUM(v.views)::int AS count
    FROM set_daily_views v
    JOIN dj_sets s ON s.id = v.dj_set_id
    WHERE v.day >= (now() at time zone 'utc')::date - ${days - 1}::int AND ${LIVE_SET}
    GROUP BY s.id
    ORDER BY count DESC, s.published_at DESC
    LIMIT ${Math.min(Math.max(options.limit ?? 10, 1), 100)}`);
  return result.rows;
}

/** Sets saved by the most members in the last `days` days (at least MIN_LIKES_FOR_CHART). */
export async function mostLikedSets(
  db: DbExecutor,
  options: { days?: number; limit?: number } = {},
): Promise<ChartSet[]> {
  const days = Math.min(Math.max(options.days ?? 30, 1), 365);
  const result = await db.execute<ChartSet>(sql`
    SELECT s.id, s.slug, s.display_title AS title, COUNT(*)::int AS count
    FROM set_likes l
    JOIN dj_sets s ON s.id = l.dj_set_id
    WHERE l.created_at >= now() - make_interval(days => ${days}) AND ${LIVE_SET}
    GROUP BY s.id
    HAVING COUNT(*) >= ${MIN_LIKES_FOR_CHART}
    ORDER BY count DESC, s.published_at DESC
    LIMIT ${Math.min(Math.max(options.limit ?? 10, 1), 100)}`);
  return result.rows;
}

/** Tracks saved by the most members in the last `days` days (at least MIN_LIKES_FOR_CHART). */
export async function mostLikedTracks(
  db: DbExecutor,
  options: { days?: number; limit?: number } = {},
): Promise<ChartTrack[]> {
  const days = Math.min(Math.max(options.days ?? 30, 1), 365);
  const result = await db.execute<ChartTrack>(sql`
    SELECT t.slug, t.title, t.version,
      (SELECT string_agg(a.name, ', ' ORDER BY ta.position)
         FROM track_artists ta JOIN artists a ON a.id = ta.artist_id
        WHERE ta.track_id = t.id AND ta.role = 'main') AS artists,
      COUNT(*)::int AS sets
    FROM track_likes l
    JOIN tracks t ON t.id = l.track_id
    WHERE l.created_at >= now() - make_interval(days => ${days}) AND t.visibility = 'published'
    GROUP BY t.id
    HAVING COUNT(*) >= ${MIN_LIKES_FOR_CHART}
    ORDER BY sets DESC, t.title_normalized ASC
    LIMIT ${Math.min(Math.max(options.limit ?? 10, 1), 100)}`);
  return result.rows;
}

export type ChartFamily = { slug: string; title: string; artist: string; versions: number };

/**
 * Originals with the most versions played (remixes, edits, mashup parts): the original's page
 * lists them all.
 */
export async function mostVersionedTracks(db: DbExecutor, limit: number): Promise<ChartFamily[]> {
  const { rows } = await db.execute<ChartFamily>(sql`
    SELECT o.slug, o.title, MIN(ar.name) AS artist, COUNT(DISTINCT v.id)::int AS versions
    FROM tracks o
    JOIN entities oe ON oe.id = o.id AND oe.merged_into_id IS NULL
    JOIN track_artists oa ON oa.track_id = o.id AND oa.role = 'main'
    JOIN artists ar ON ar.id = oa.artist_id
    JOIN tracks v ON v.title_normalized = o.title_normalized AND v.visibility = 'published'
    JOIN track_artists va ON va.track_id = v.id AND va.role = 'main' AND va.artist_id = oa.artist_id
    WHERE (o.version IS NULL OR o.version = '') AND o.visibility = 'published'
    GROUP BY o.slug, o.title
    HAVING COUNT(DISTINCT v.id) >= 2
    ORDER BY versions DESC, o.title
    LIMIT ${limit}`);
  return rows;
}

export type Charts = {
  topTracks: ChartTrack[];
  trendingTracks: ChartTrack[];
  topArtists: ChartArtist[];
  wantedIds: ChartId[];
  recentlyIdentified: ChartIdentified[];
  contributors: ChartContributor[];
  viewedSets: ChartSet[];
  likedSets: ChartSet[];
  likedTracks: ChartTrack[];
  mashupTracks: ChartTrack[];
};

export async function loadCharts(db: DbExecutor, limit: number): Promise<Charts> {
  const [
    top,
    trending,
    artists,
    wanted,
    recent,
    contributors,
    viewed,
    likedSets,
    likedTracks,
    mashups,
  ] = await Promise.all([
    topTracks(db, { limit }),
    topTracks(db, { limit, sinceDays: 30 }),
    topArtists(db, limit),
    mostWantedIds(db, limit),
    recentlyIdentified(db, limit),
    topContributors(db, { limit }),
    mostViewedSets(db, { limit }),
    mostLikedSets(db, { limit }),
    mostLikedTracks(db, { limit }),
    topTracks(db, { limit, mashups: true }),
  ]);
  // Covers and players for the set charts, in one query batch.
  const setIds = [...new Set([...viewed, ...likedSets].map((s) => s.id))];
  const summaries = new Map((await summarizeSets(db, setIds)).map((s) => [s.slug, s]));
  const withSummary = (sets: ChartSet[]) =>
    sets.map((set) => {
      const summary = summaries.get(set.slug);
      return summary ? { ...set, summary } : set;
    });
  return {
    topTracks: top,
    trendingTracks: trending,
    topArtists: artists,
    wantedIds: wanted,
    recentlyIdentified: recent,
    contributors,
    viewedSets: withSummary(viewed),
    likedSets: withSummary(likedSets),
    likedTracks,
    mashupTracks: mashups,
  };
}
