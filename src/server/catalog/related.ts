import { sql } from "drizzle-orm";
import type { DbExecutor } from "@/server/db/types";

/**
 * Related pages that give track and artist pages their own content (and search engines more
 * paths through the catalogue). Published sets and public track pages only.
 */

export type RelatedTrack = {
  slug: string;
  title: string;
  version: string | null;
  artist: string;
  count: number;
};

/** Tracks DJs played right before or after this one. */
export async function playedNextTo(db: DbExecutor, trackId: string, limit = 10) {
  const { rows } = await db.execute<RelatedTrack>(sql`
    SELECT t2.slug, t2.title, t2.version, COALESCE(MIN(e2.raw_artist), '') AS artist,
      COUNT(*)::int AS count
    FROM tracklist_entries e
    JOIN dj_sets s ON s.id = e.dj_set_id AND s.visibility = 'published'
    JOIN tracklist_entries e2 ON e2.dj_set_id = e.dj_set_id
      AND abs(e2.position - e.position) = 1 AND e2.identification <> 'unidentified'
    JOIN tracks t2 ON t2.id = e2.track_id AND t2.visibility = 'published'
    WHERE e.track_id = ${trackId} AND t2.id <> ${trackId}
    GROUP BY t2.slug, t2.title, t2.version
    ORDER BY count DESC, t2.title
    LIMIT ${limit}`);
  return rows;
}

/** Tracks an artist plays most in their published sets. */
export async function artistTopTracks(db: DbExecutor, artistId: string, limit = 12) {
  const { rows } = await db.execute<RelatedTrack>(sql`
    SELECT t.slug, t.title, t.version, COALESCE(MIN(e.raw_artist), '') AS artist,
      COUNT(DISTINCT s.id)::int AS count
    FROM dj_set_artists a
    JOIN dj_sets s ON s.id = a.dj_set_id AND s.visibility = 'published'
    JOIN tracklist_entries e ON e.dj_set_id = s.id AND e.identification <> 'unidentified'
    JOIN tracks t ON t.id = e.track_id AND t.visibility = 'published'
    WHERE a.artist_id = ${artistId}
    GROUP BY t.slug, t.title, t.version
    ORDER BY count DESC, t.title
    LIMIT ${limit}`);
  return rows;
}

export type RelatedArtist = { slug: string; name: string; count: number };

/** Artists who share sets with this one (b2b, back-to-back, joint sets). */
export async function playsWith(db: DbExecutor, artistId: string, limit = 10) {
  const { rows } = await db.execute<RelatedArtist>(sql`
    SELECT ar.slug, ar.name, COUNT(DISTINCT s.id)::int AS count
    FROM dj_set_artists a
    JOIN dj_sets s ON s.id = a.dj_set_id AND s.visibility = 'published'
    JOIN dj_set_artists a2 ON a2.dj_set_id = s.id AND a2.artist_id <> a.artist_id
    JOIN artists ar ON ar.id = a2.artist_id AND ar.visibility = 'published'
    WHERE a.artist_id = ${artistId}
    GROUP BY ar.slug, ar.name
    ORDER BY count DESC, ar.name
    LIMIT ${limit}`);
  return rows;
}
