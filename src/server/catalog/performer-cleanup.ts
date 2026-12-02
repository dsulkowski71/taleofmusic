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

/**
 * Re-reads who played in every set with the current rules (refinePerformers): shows and events
 * saved as artists, guests glued to a host's name, "A F2F B", two artists joined by "&"… Sets
 * whose performers change are linked to the right artists, their public name starts with the
 * new names, and the wrong artist pages lose their sets and hide. Returns sets changed.
 */
export async function refineSetPerformers(db: DbExecutor, maxChanges = 25): Promise<number> {
  const { refinePerformers, joinPerformers } = await import("@/features/set-editor/performers");
  const { normalizeName } = await import("@/lib/text/normalize");
  const { refreshSetPages } = await import("@/server/sets/set-service");
  const { rows } = await db.execute<{
    id: string;
    title: string;
    source_title: string | null;
    names: string[];
    ids: string[];
    together: boolean;
  }>(sql`
    SELECT s.id, s.display_title AS title,
      (SELECT ss.original_title FROM set_sources ss WHERE ss.dj_set_id = s.id
        ORDER BY ss.created_at LIMIT 1) AS source_title,
      array_agg(a.name ORDER BY d.position) AS names,
      array_agg(a.id::text ORDER BY d.position) AS ids,
      bool_or(d.role::text = 'b2b') AS together
    FROM dj_sets s
    JOIN dj_set_artists d ON d.dj_set_id = s.id
    JOIN artists a ON a.id = d.artist_id
    GROUP BY s.id`);
  const touchedArtists = new Set<string>();
  let changed = 0;
  for (const row of rows) {
    if (changed >= maxChanges) break;
    const current = row.names;
    const together = row.together || /\s(?:b2b|f2f|vs\.?|x)\s/i.test(row.title);
    const next = refinePerformers(
      current.join(together ? " b2b " : ", "),
      row.source_title ?? row.title,
    );
    const same =
      next.length === current.length &&
      next.every((name, i) => normalizeName(name) === normalizeName(current[i]!));
    if (same) continue;
    await db.delete(djSetArtists).where(eq(djSetArtists.djSetId, row.id));
    for (const [position, name] of next.entries()) {
      const resolved = await resolveArtistName(db, name);
      await db
        .insert(djSetArtists)
        .values({
          djSetId: row.id,
          artistId: resolved.artistId,
          role: together && position > 0 ? "b2b" : "performer",
          position,
        })
        .onConflictDoNothing();
    }
    // "Aly & Fila Dan Stone - Future Sound of Egypt 989" → "Aly & Fila, Dan Stone - …"
    const split = /^(.+?) - (.+)$/.exec(row.title);
    if (split && next.length > 0) {
      const title = `${joinPerformers(next, together)} - ${split[2]}`.slice(0, 300);
      await db.execute(sql`
        UPDATE dj_sets SET display_title = ${title}, display_title_normalized = ${normalizeName(title)}
        WHERE id = ${row.id}`);
    }
    for (const id of row.ids) touchedArtists.add(id);
    await refreshSetPages(db, row.id);
    changed += 1;
  }
  for (const id of touchedArtists) await refreshArtistPublication(db, id);
  return changed;
}
