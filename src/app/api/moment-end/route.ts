import { sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured } from "@/config/env.server";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

/**
 * Where a track's part of a published set ends (the next row's start): playlists saved before
 * they kept this ask once, so they can move on by themselves. {end: seconds | null}.
 */
export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("set") ?? "";
  const seconds = Number(request.nextUrl.searchParams.get("t"));
  const headers = { "Cache-Control": "public, max-age=3600" };
  if (!/^[a-z0-9-]{1,200}$/.test(slug) || !Number.isInteger(seconds) || seconds < 0)
    return NextResponse.json({ end: null }, { headers });
  if (!isDatabaseConfigured()) return NextResponse.json({ end: null }, { headers });
  try {
    const { rows } = await getDb().execute<{ end: number | null }>(sql`
      SELECT MIN(e.start_seconds)::int AS end
      FROM tracklist_entries e JOIN dj_sets s ON s.id = e.dj_set_id
      WHERE s.slug = ${slug} AND s.visibility = 'published' AND e.start_seconds > ${seconds}`);
    return NextResponse.json({ end: rows[0]?.end ?? null }, { headers });
  } catch {
    return NextResponse.json({ end: null });
  }
}
