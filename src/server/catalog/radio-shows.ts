import { sql } from "drizzle-orm";
import { RADIO_SHOWS, type RadioShow } from "@/features/set-editor/radio-shows";
import { normalizeName } from "@/lib/text/normalize";
import { slugify } from "@/lib/validation/common";
import type { DbExecutor } from "@/server/db/types";

/**
 * Radio shows and podcasts as pages: each episode is a published set whose event is
 * "<show> <number>" (as the title reading names it). A show page is indexed once it has
 * at least two episodes with tracklists.
 */

/** Owner's decision (Dec 2026): a show page is indexed from its first episode. */
export const MIN_EPISODES_FOR_SHOW = 1;

export type ShowSummary = RadioShow & { slug: string; episodes: number; latestOn: string | null };

export type ShowEpisode = {
  setSlug: string;
  title: string;
  episode: string;
  performers: string;
  performedOn: string | null;
  tracks: number;
};

export const showSlug = (show: RadioShow) => slugify(show.name);

export function findShow(slug: string): RadioShow | null {
  return RADIO_SHOWS.find((show) => showSlug(show) === slug) ?? null;
}

const pattern = (show: RadioShow) =>
  `^${normalizeName(show.name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} [0-9]+$`;

/** Every show with at least one published episode, most episodes first. */
export async function listShows(db: DbExecutor): Promise<ShowSummary[]> {
  const { rows } = await db.execute<{ name: string; set_count: number; latest: string | null }>(sql`
    SELECT e.name_normalized AS name, COUNT(DISTINCT s.id)::int AS set_count,
      MAX(COALESCE(s.performed_on, s.published_at::date))::text AS latest
    FROM events e
    JOIN dj_sets s ON s.event_id = e.id AND s.visibility = 'published'
    WHERE e.name_normalized ~ ' [0-9]+$'
    GROUP BY e.name_normalized`);
  const shows: ShowSummary[] = [];
  for (const show of RADIO_SHOWS) {
    const re = new RegExp(pattern(show));
    const mine = rows.filter((row) => re.test(row.name));
    if (mine.length === 0) continue;
    shows.push({
      ...show,
      slug: showSlug(show),
      episodes: mine.reduce((sum, row) => sum + row.set_count, 0),
      latestOn:
        mine
          .map((row) => row.latest)
          .filter(Boolean)
          .sort()
          .at(-1) ?? null,
    });
  }
  return shows.sort((a, b) => b.episodes - a.episodes || a.name.localeCompare(b.name));
}

/** A show's episodes on the site, newest episode number first. */
export async function showEpisodes(db: DbExecutor, show: RadioShow): Promise<ShowEpisode[]> {
  const { rows } = await db.execute<{
    slug: string;
    title: string;
    event: string;
    performed_on: string | null;
    tracks: number;
    performers: string | null;
  }>(sql`
    SELECT s.slug, s.display_title AS title, e.name AS event, s.performed_on::text AS performed_on,
      (SELECT COUNT(*) FROM tracklist_entries t WHERE t.dj_set_id = s.id)::int AS tracks,
      (SELECT string_agg(a.name, ' b2b ' ORDER BY sa.position)
        FROM dj_set_artists sa JOIN artists a ON a.id = sa.artist_id
        WHERE sa.dj_set_id = s.id) AS performers
    FROM events e
    JOIN dj_sets s ON s.event_id = e.id AND s.visibility = 'published'
    WHERE e.name_normalized ~ ${pattern(show)}
    LIMIT 2000`);
  return rows
    .map((row) => ({
      setSlug: row.slug,
      title: row.title,
      episode: row.event.match(/(\d+)\s*$/)?.[1] ?? "",
      performers: row.performers ?? "",
      performedOn: row.performed_on,
      tracks: row.tracks,
    }))
    .sort((a, b) => Number(b.episode) - Number(a.episode));
}
