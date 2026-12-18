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
export async function refineSetPerformers(db: DbExecutor, maxChanges = 8): Promise<number> {
  const { refinePerformers, joinPerformers } = await import("@/features/set-editor/performers");
  const { detectSetDetails, tidyDisplayTitle } = await import("@/features/set-editor/detect");
  const { splitPerformers } = await import("@/features/set-editor/schema");
  const { normalizeName } = await import("@/lib/text/normalize");
  const { refreshSetPages } = await import("@/server/sets/set-service");
  const { rows } = await db.execute<{
    id: string;
    title: string;
    source_title: string | null;
    source_description: string | null;
    names: string[] | null;
    ids: string[] | null;
    together: boolean | null;
    festival_channel: string | null;
  }>(sql`
    SELECT s.id, s.display_title AS title,
      (SELECT w.label FROM found_sets f JOIN watch_sources w ON w.id = f.source_id
        WHERE f.dj_set_id = s.id AND w.kind = 'festival' LIMIT 1) AS festival_channel,
      src.original_title AS source_title, src.original_description AS source_description,
      array_agg(a.name ORDER BY d.position) FILTER (WHERE a.id IS NOT NULL) AS names,
      array_agg(a.id::text ORDER BY d.position) FILTER (WHERE a.id IS NOT NULL) AS ids,
      bool_or(d.role::text = 'b2b') AS together
    FROM dj_sets s
    LEFT JOIN LATERAL (
      SELECT ss.original_title, ss.original_description FROM set_sources ss
      WHERE ss.dj_set_id = s.id ORDER BY ss.created_at LIMIT 1
    ) src ON true
    LEFT JOIN dj_set_artists d ON d.dj_set_id = s.id
    LEFT JOIN artists a ON a.id = d.artist_id
    GROUP BY s.id, src.original_title, src.original_description`);
  const touchedArtists = new Set<string>();
  let changed = 0;
  for (const row of rows) {
    if (changed >= maxChanges) break;
    const current = row.names ?? [];
    let together = Boolean(row.together) || /\s(?:b2b|f2f|vs\.?|x)\s/i.test(row.title);
    // Read again from the upload's own title, as a new set would be.
    let next: string[] = [];
    let title = row.title;
    if (row.source_title) {
      const read = detectSetDetails({
        title: row.source_title,
        description: row.source_description,
        knownFestivals: row.festival_channel ? [row.festival_channel] : [],
        recordedOn: null,
        channelArtist: null,
      });
      if (read.performers) {
        next = splitPerformers(read.performers);
        together = /\sb2b\s/i.test(read.performers);
        // Keep the editor's place names; only the performer part and repeats change.
        const rest = /^.+? - (.+)$/.exec(row.title)?.[1];
        const readRest = /^.+? - (.+)$/.exec(read.displayTitle)?.[1];
        title = `${joinPerformers(next, together)} - ${readRest && !rest?.trim() ? readRest : (rest ?? readRest ?? "")}`;
        // Read again when the old name kept a venue after "@" or was written in capitals.
        const shouting = rest ? !/\p{Ll}/u.test(rest) && /\p{Lu}{4}/u.test(rest) : false;
        // …or when the old name is a shorter part of the new reading ("Verknipt" →
        // "Verknipt x Face 2 Face 2026").
        const words = (text: string) => normalizeName(text).split(" ").filter(Boolean);
        const shorterPart =
          rest && readRest
            ? words(rest).length < words(readRest).length &&
              words(rest).every((word) => words(readRest).includes(word))
            : false;
        if (
          (/^(?:guest|episode|ep\.?)\b/i.test(rest ?? "") ||
            /\s@\s/.test(rest ?? "") ||
            shouting ||
            shorterPart) &&
          readRest
        ) {
          title = `${joinPerformers(next, together)} - ${readRest}`;
        }
      }
    }
    if (next.length === 0 && current.length > 0) {
      next = refinePerformers(
        current.join(together ? " b2b " : ", "),
        row.source_title ?? row.title,
      );
      const rest = /^.+? - (.+)$/.exec(row.title)?.[1];
      if (next.length > 0 && rest) title = `${joinPerformers(next, together)} - ${rest}`;
    }
    title = tidyDisplayTitle(title.replace(/\s+-\s*$/, "")).slice(0, 300);
    const samePeople =
      next.length === 0 ||
      (next.length === current.length &&
        next.every((name, i) => normalizeName(name) === normalizeName(current[i]!)));
    const sameTitle = title === row.title;
    if (samePeople && sameTitle) continue;
    if (!samePeople) {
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
      for (const id of row.ids ?? []) touchedArtists.add(id);
    }
    if (!sameTitle) {
      await db.execute(sql`
        UPDATE dj_sets SET display_title = ${title}, display_title_normalized = ${normalizeName(title)}
        WHERE id = ${row.id}`);
    }
    await refreshSetPages(db, row.id);
    changed += 1;
  }
  for (const id of touchedArtists) await refreshArtistPublication(db, id);
  return changed;
}

/**
 * After the thresholds for search engines went up (a track needs 2 sets, an artist a set or 3
 * plays), re-checks the pages still marked indexable below them, a batch per run.
 */
export async function recheckThinPages(db: DbExecutor): Promise<number> {
  // Thin pages out of search engines (Dec 2026: back to these limits after indexing every page
  // brought a sharp fall in Google traffic). Same rules as evaluateTrackPage /
  // evaluateArtistPage / evaluateOccasionPage, for all pages at once: an original
  // counts the sets of every version (same title, a shared main artist).
  const tracksDone = await db.execute(sql`
    UPDATE tracks t SET indexable = false
    WHERE t.indexable = true AND (
      SELECT COUNT(DISTINCT e.dj_set_id) FROM tracklist_entries e
      JOIN dj_sets s ON s.id = e.dj_set_id AND s.visibility = 'published' AND s.indexable = true
      WHERE e.track_id = t.id OR (t.version IS NULL AND e.track_id IN (
        SELECT f.id FROM tracks f
        JOIN track_artists fa ON fa.track_id = f.id AND fa.role = 'main'
        JOIN track_artists ta ON ta.track_id = t.id AND ta.role = 'main'
          AND ta.artist_id = fa.artist_id
        WHERE f.title_normalized = t.title_normalized))
    ) < 2`);
  const artistsDone = await db.execute(sql`
    UPDATE artists a SET indexable = false
    WHERE a.indexable = true
      AND NOT EXISTS (SELECT 1 FROM dj_set_artists d JOIN dj_sets s ON s.id = d.dj_set_id
        AND s.visibility = 'published' AND s.indexable = true WHERE d.artist_id = a.id)
      AND (SELECT COUNT(*) FROM track_artists ta JOIN tracklist_entries e ON e.track_id = ta.track_id
        JOIN dj_sets s ON s.id = e.dj_set_id AND s.visibility = 'published' AND s.indexable = true
        WHERE ta.artist_id = a.id) < 3`);
  // Festivals, editions, events and venues: at least 2 published sets, one of them indexed.
  const setsOf = (where: string) => `
    (SELECT COUNT(*) FROM dj_sets s WHERE s.visibility = 'published' AND ${where}) < 2
    OR NOT EXISTS (SELECT 1 FROM dj_sets s WHERE s.visibility = 'published'
      AND s.indexable = true AND ${where})`;
  let occasionsDone = 0;
  for (const [table, where] of [
    ["festival_editions", "s.festival_edition_id = o.id"],
    ["events", "s.event_id = o.id"],
    ["venues", "s.venue_id = o.id"],
    [
      "festivals",
      "s.festival_edition_id IN (SELECT e.id FROM festival_editions e WHERE e.festival_id = o.id)",
    ],
  ] as const) {
    const done = await db.execute(
      sql.raw(
        `UPDATE ${table} o SET indexable = false WHERE o.indexable = true AND (${setsOf(where)})`,
      ),
    );
    occasionsDone += done.rowCount ?? 0;
  }
  return (tracksDone.rowCount ?? 0) + (artistsDone.rowCount ?? 0) + occasionsDone;
}
