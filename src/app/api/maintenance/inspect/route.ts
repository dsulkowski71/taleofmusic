import { timingSafeEqual } from "node:crypto";
import { desc, inArray, sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured, serverEnv } from "@/config/env.server";
import { getDb } from "@/server/db/client";
import { foundSets } from "@/server/db/schema";
import { importFromUrl, type ImportTrace } from "@/server/import/import-service";
import { notASetReason } from "@/server/discovery/rules";

export const dynamic = "force-dynamic";

function authorized(request: NextRequest): boolean {
  const expected = serverEnv.MAINTENANCE_TOKEN;
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!expected || !given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Diagnostics for finding sets (maintenance token only):
 * - ?url=… reads one upload and shows what the importer found and why it would be kept or not;
 * - otherwise lists the latest uploads that were skipped or are waiting, with their reasons.
 */
export async function GET(request: NextRequest) {
  if (!authorized(request)) return new NextResponse("Not found", { status: 404 });
  const url = request.nextUrl.searchParams.get("url");
  if (url === "all-artists" && isDatabaseConfigured()) {
    // Every public artist: as DJ (sets) and as producer (plays), with one set title each.
    const { rows } = await getDb().execute(sql`
      SELECT a.name,
        (SELECT COUNT(*)::int FROM dj_set_artists d JOIN dj_sets s ON s.id = d.dj_set_id
          AND s.visibility = 'published' WHERE d.artist_id = a.id) AS sets,
        (SELECT COUNT(*)::int FROM track_artists t WHERE t.artist_id = a.id) AS tracks,
        (SELECT s.display_title FROM dj_set_artists d JOIN dj_sets s ON s.id = d.dj_set_id
          WHERE d.artist_id = a.id LIMIT 1) AS example
      FROM artists a WHERE a.visibility = 'published' ORDER BY a.name`);
    return NextResponse.json({ count: rows.length, rows });
  }
  if (url === "odd-artists" && isDatabaseConfigured()) {
    // Artist names that look like times or numbers, with the rows they came from.
    const { rows } = await getDb().execute(sql`
      SELECT a.name, e.raw_artist, e.raw_title, e.raw_version, e.start_seconds, e.position,
        s.slug AS set_slug
      FROM artists a
      JOIN track_artists ta ON ta.artist_id = a.id
      JOIN tracklist_entries e ON e.track_id = ta.track_id
      JOIN dj_sets s ON s.id = e.dj_set_id
      WHERE a.name ~ '^[0-9]' AND a.visibility = 'published'
      ORDER BY a.name LIMIT 150`);
    const { rows: total } = await getDb().execute(
      sql`SELECT COUNT(*)::int AS n FROM artists WHERE name ~ '^[0-9]' AND visibility = 'published'`,
    );
    return NextResponse.json({ total, rows });
  }
  if (url) {
    const trace: ImportTrace = {
      commentCount: 0,
      descriptionLength: 0,
      candidates: [],
      metadataError: null,
    };
    const outcome = await importFromUrl(
      url,
      {
        fetchEnabled: serverEnv.SET_IMPORT_FETCH_ENABLED,
        youtubeApiKey: serverEnv.YOUTUBE_API_KEY,
      },
      trace,
    );
    if (!outcome.ok) return NextResponse.json({ ok: false, message: outcome.message, trace });
    const { source, proposals, proposalOrigin, notes } = outcome.preview;
    return NextResponse.json({
      ok: true,
      title: source.title,
      durationSeconds: source.durationSeconds,
      notASet: notASetReason({
        title: source.title ?? "",
        durationSeconds: source.durationSeconds,
      }),
      origin: proposalOrigin,
      tracks: proposals.length,
      named: proposals.filter((p) => p.artist && p.title).length,
      notes,
      trace,
      description: source.description?.slice(0, 4000) ?? null,
      proposals: proposals.slice(0, 60).map((p) => p.raw),
    });
  }
  if (!isDatabaseConfigured()) return NextResponse.json({ found: [] });
  const found = await getDb()
    .select({
      url: foundSets.url,
      title: foundSets.title,
      status: foundSets.status,
      reason: foundSets.reason,
      tracks: foundSets.tracks,
      named: foundSets.namedTracks,
      checks: foundSets.checks,
    })
    .from(foundSets)
    .where(inArray(foundSets.status, ["waiting", "skipped", "new"]))
    .orderBy(desc(foundSets.checkedAt))
    .limit(200);
  const { rows: counts } = await getDb().execute<{ status: string; n: number }>(
    sql`SELECT status, COUNT(*)::int AS n FROM found_sets GROUP BY status ORDER BY status`,
  );
  const { rows: sources } = await getDb().execute<{ checked: number; total: number }>(
    sql`SELECT COUNT(last_checked_at)::int AS checked, COUNT(*)::int AS total FROM watch_sources`,
  );
  return NextResponse.json({ counts, sources: sources[0], found });
}
