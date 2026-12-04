import { sql } from "drizzle-orm";
import { normalizeName } from "@/lib/text/normalize";
import type { DbExecutor } from "@/server/db/types";
import { summarizeSets } from "@/server/sets/public-sets";
import type { DjSetSummary } from "@/features/dj-sets/types";

export type NewsMention = { name: string; slug: string };
export type NewsRelated = {
  festivals: NewsMention[];
  artists: NewsMention[];
  sets: DjSetSummary[];
};

/**
 * What an article talks about, from the catalogue: festivals and DJs named in its text, and
 * the newest published sets from them ("Sets from this story"). Names shorter than 4 letters
 * are left out (too easy to match by chance).
 */
export async function newsRelated(db: DbExecutor, text: string, limit = 8): Promise<NewsRelated> {
  const haystack = ` ${normalizeName(text)} `;
  const mentioned = (name: string) => {
    const key = normalizeName(name);
    return key.length >= 4 && haystack.includes(` ${key} `);
  };
  const { rows: festivalRows } = await db.execute<{ id: string; name: string; slug: string }>(sql`
    SELECT f.id, f.name, f.slug FROM festivals f
    WHERE f.visibility = 'published'
      AND EXISTS (SELECT 1 FROM festival_editions e JOIN dj_sets s ON s.festival_edition_id = e.id
        AND s.visibility = 'published' WHERE e.festival_id = f.id)`);
  const { rows: artistRows } = await db.execute<{ id: string; name: string; slug: string }>(sql`
    SELECT a.id, a.name, a.slug FROM artists a
    WHERE a.visibility = 'published'
      AND NOT EXISTS (SELECT 1 FROM festivals f WHERE f.name_normalized = a.name_normalized)
      AND a.name_normalized !~ '(festival|fest|weekend|open air)'
      AND EXISTS (SELECT 1 FROM dj_set_artists d JOIN dj_sets s ON s.id = d.dj_set_id
        AND s.visibility = 'published' WHERE d.artist_id = a.id)`);
  const festivals = festivalRows.filter((row) => mentioned(row.name));
  const artists = artistRows.filter((row) => mentioned(row.name));
  if (festivals.length === 0 && artists.length === 0)
    return { festivals: [], artists: [], sets: [] };

  const festivalIds = festivals.map((row) => row.id);
  const artistIds = artists.map((row) => row.id);
  const { rows: setRows } = await db.execute<{ id: string }>(sql`
    SELECT s.id FROM dj_sets s
    LEFT JOIN festival_editions e ON e.id = s.festival_edition_id
    WHERE s.visibility = 'published' AND (
      ${
        festivalIds.length > 0
          ? sql`e.festival_id IN (${sql.join(
              festivalIds.map((id) => sql`${id}::uuid`),
              sql`, `,
            )})`
          : sql`false`
      }
      OR ${
        artistIds.length > 0
          ? sql`EXISTS (SELECT 1 FROM dj_set_artists d WHERE d.dj_set_id = s.id AND d.artist_id IN (${sql.join(
              artistIds.map((id) => sql`${id}::uuid`),
              sql`, `,
            )}))`
          : sql`false`
      }
    )
    ORDER BY s.performed_on DESC NULLS LAST, s.published_at DESC
    LIMIT ${limit}`);
  const sets = await summarizeSets(
    db,
    setRows.map((row) => row.id),
  );
  const strip = ({ name, slug }: { name: string; slug: string }) => ({ name, slug });
  return { festivals: festivals.map(strip), artists: artists.map(strip).slice(0, 12), sets };
}
