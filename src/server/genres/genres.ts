import { sql } from "drizzle-orm";
import { GENRES, genreFamily, isGenreSlug, type GenreSlug } from "@/features/genres/genres";

/** `g.genre IN (…)`: a main genre also takes its subgenres' sets. */
export function genreIn(column: ReturnType<typeof sql>, slug: string) {
  return sql`${column} IN (${sql.join(
    genreFamily(slug).map((g) => sql`${g}`),
    sql`, `,
  )})`;
}
import type { DbExecutor } from "@/server/db/types";

/**
 * Genres on public pages. Only sets carry genres; an artist's or a track's genres are the
 * genres of the published sets they appear in, most frequent first.
 */

export type GenreCount = { slug: GenreSlug; name: string; sets: number };

/** Every genre with its number of published sets (genres without sets are left out). */
export async function genreCounts(db: DbExecutor): Promise<GenreCount[]> {
  const { rows } = await db.execute<{ genre: string; sets: number }>(sql`
    SELECT g.genre, COUNT(DISTINCT s.id)::int AS sets
    FROM set_genres g
    JOIN dj_sets s ON s.id = g.dj_set_id AND s.visibility = 'published'
    GROUP BY g.genre`);
  const counts = new Map(rows.map((r) => [r.genre, r.sets]));
  return GENRES.filter((g) => (counts.get(g.slug) ?? 0) > 0)
    .map((g) => ({ slug: g.slug, name: g.name, sets: counts.get(g.slug) ?? 0 }))
    .sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name));
}

export async function genreSetCount(db: DbExecutor, genre: GenreSlug): Promise<number> {
  const { rows } = await db.execute<{ n: number }>(sql`
    SELECT COUNT(DISTINCT s.id)::int AS n
    FROM set_genres g JOIN dj_sets s ON s.id = g.dj_set_id AND s.visibility = 'published'
    WHERE ${genreIn(sql`g.genre`, genre)}`);
  return rows[0]?.n ?? 0;
}

/** Up to three genres from the published sets an artist performed. */
export async function artistGenres(db: DbExecutor, artistId: string): Promise<GenreSlug[]> {
  const { rows } = await db.execute<{ genre: string }>(sql`
    SELECT g.genre
    FROM set_genres g
    JOIN dj_sets s ON s.id = g.dj_set_id AND s.visibility = 'published'
    JOIN dj_set_artists a ON a.dj_set_id = s.id AND a.artist_id = ${artistId}
    GROUP BY g.genre ORDER BY COUNT(*) DESC, g.genre LIMIT 3`);
  return rows.map((r) => r.genre).filter(isGenreSlug);
}

/** Up to three genres from the published sets a track was played in. */
export async function trackGenres(db: DbExecutor, trackId: string): Promise<GenreSlug[]> {
  const { rows } = await db.execute<{ genre: string }>(sql`
    SELECT g.genre
    FROM set_genres g
    JOIN dj_sets s ON s.id = g.dj_set_id AND s.visibility = 'published'
    JOIN tracklist_entries e ON e.dj_set_id = s.id AND e.track_id = ${trackId}
      AND e.identification <> 'unidentified'
    GROUP BY g.genre ORDER BY COUNT(DISTINCT s.id) DESC, g.genre LIMIT 3`);
  return rows.map((r) => r.genre).filter(isGenreSlug);
}

export type GenreArtist = { slug: string; name: string; sets: number };

/** Artists with the most published sets in a genre. */
export async function topArtistsInGenre(
  db: DbExecutor,
  genre: GenreSlug,
  limit = 12,
): Promise<GenreArtist[]> {
  const { rows } = await db.execute<GenreArtist>(sql`
    SELECT ar.slug, ar.name, COUNT(DISTINCT s.id)::int AS sets
    FROM set_genres g
    JOIN dj_sets s ON s.id = g.dj_set_id AND s.visibility = 'published'
    JOIN dj_set_artists a ON a.dj_set_id = s.id
    JOIN artists ar ON ar.id = a.artist_id
    JOIN entities en ON en.id = ar.id AND en.merged_into_id IS NULL
    WHERE ${genreIn(sql`g.genre`, genre)}
    GROUP BY ar.slug, ar.name
    ORDER BY sets DESC, ar.name LIMIT ${limit}`);
  return rows;
}

export type GenreTrack = {
  slug: string;
  title: string;
  version: string | null;
  artist: string;
  sets: number;
};

/** Tracks played in the most published sets of a genre. */
export async function topTracksInGenre(
  db: DbExecutor,
  genre: GenreSlug,
  limit = 15,
): Promise<GenreTrack[]> {
  const { rows } = await db.execute<GenreTrack>(sql`
    SELECT t.slug, t.title, t.version,
      COALESCE(MAX(e.raw_artist), '') AS artist,
      COUNT(DISTINCT s.id)::int AS sets
    FROM set_genres g
    JOIN dj_sets s ON s.id = g.dj_set_id AND s.visibility = 'published'
    JOIN tracklist_entries e ON e.dj_set_id = s.id AND e.identification <> 'unidentified'
    JOIN tracks t ON t.id = e.track_id AND t.visibility = 'published'
    WHERE ${genreIn(sql`g.genre`, genre)}
    GROUP BY t.slug, t.title, t.version
    ORDER BY sets DESC, t.title LIMIT ${limit}`);
  return rows;
}

/** A set's own genres, in the editor's order of the list. */
export async function setGenresOf(db: DbExecutor, setId: string): Promise<GenreSlug[]> {
  const { rows } = await db.execute<{ genre: string }>(
    sql`SELECT genre FROM set_genres WHERE dj_set_id = ${setId}`,
  );
  const own = new Set(rows.map((r) => r.genre));
  return GENRES.filter((g) => own.has(g.slug)).map((g) => g.slug);
}
