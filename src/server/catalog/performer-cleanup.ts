import { and, eq, sql } from "drizzle-orm";
import { cleanPerformer } from "@/features/set-editor/schema";
import { refreshArtistPublication, resolveArtistName } from "@/server/catalog/artists";
import { djSetArtists } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

/**
 * Performers saved before names were cleaned ("Nicky Romero PRR715", "Team Green: Atmozfears",
 * "Loudness 2026"): each set is moved to the real artist (or loses a name that is an event),
 * and the wrong artist pages lose their sets and hide. Returns how many set links changed.
 */
export async function fixPerformerNames(db: DbExecutor, limit = 40): Promise<number> {
  const { rows } = await db.execute<{
    set_id: string;
    artist_id: string;
    name: string;
    position: number;
    role: string;
  }>(sql`
    SELECT dsa.dj_set_id AS set_id, a.id AS artist_id, a.name, dsa.position, dsa.role::text AS role
    FROM dj_set_artists dsa JOIN artists a ON a.id = dsa.artist_id
    WHERE a.name ~ ':' OR a.name ~* '\\s(pres\\.?|presents|present)\\s' OR a.name ~* '^(takeover|guest\\s*mix|mixed by|hosted by|by)\\s'
       OR a.name ~* '\\s(takeover|guest\\s*mix)$' OR a.name ~ '\\s[A-Z]{2,6}[0-9]{2,5}$'
       OR a.name ~* '\\s(#\\s?[0-9]{1,5}|(ep\\.?|episode)\\s*[0-9]{1,5})$' OR a.name ~ '(19|20)[0-9]{2}$'
    LIMIT ${limit}`);
  const touched = new Set<string>();
  const { refreshSetPages } = await import("@/server/sets/set-service");
  let changed = 0;
  for (const row of rows) {
    const cleaned = cleanPerformer(row.name);
    if (cleaned === row.name) continue;
    await db
      .delete(djSetArtists)
      .where(and(eq(djSetArtists.djSetId, row.set_id), eq(djSetArtists.artistId, row.artist_id)));
    if (cleaned) {
      const resolved = await resolveArtistName(db, cleaned);
      await db
        .insert(djSetArtists)
        .values({
          djSetId: row.set_id,
          artistId: resolved.artistId,
          role: row.role === "b2b" ? "b2b" : "performer",
          position: row.position,
        })
        .onConflictDoNothing();
    }
    touched.add(row.artist_id);
    await refreshSetPages(db, row.set_id);
    changed += 1;
  }
  for (const id of touched) await refreshArtistPublication(db, id);
  return changed;
}

/** Public names that still start with an uncleaned performer ("Nicky Romero PRR715 - …"). */
export async function fixSetTitles(db: DbExecutor, limit = 100): Promise<number> {
  const { rows } = await db.execute<{ id: string; title: string }>(sql`
    SELECT id, display_title AS title FROM dj_sets
    WHERE display_title ~ '^[^-]+\\s[A-Z]{2,6}[0-9]{2,5} - '
       OR display_title ~ '^[^-:]{1,30}:\\s[^-]+ - '
       OR display_title ~* '^[^-]+\\s(pres\\.?|presents)\\s[^-]+ - '
       OR display_title ~* '^takeover\\s'
    LIMIT ${limit}`);
  const { normalizeName } = await import("@/lib/text/normalize");
  let changed = 0;
  for (const row of rows) {
    const split = /^(.+?) - (.+)$/.exec(row.title);
    if (!split) continue;
    const performers = split[1]!
      .split(/\s+b2b\s+/i)
      .map((name) => cleanPerformer(name))
      .filter((name): name is string => Boolean(name))
      .join(" b2b ");
    if (!performers || performers === split[1]) continue;
    const title = `${performers} - ${split[2]}`.slice(0, 300);
    await db.execute(sql`
      UPDATE dj_sets SET display_title = ${title}, display_title_normalized = ${normalizeName(title)}
      WHERE id = ${row.id}`);
    changed += 1;
  }
  return changed;
}
