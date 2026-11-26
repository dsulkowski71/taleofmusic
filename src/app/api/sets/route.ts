import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured } from "@/config/env.server";
import { GENRES } from "@/features/genres/genres";
import { getDb } from "@/server/db/client";
import { listPublishedSets } from "@/server/sets/public-sets";

export const dynamic = "force-dynamic";

const MAX_LIMIT = 24;
const MAX_OFFSET = 2000;

/** Latest published sets, for lists that load more while scrolling. Public data only. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const offset = Math.min(Math.max(Number(params.get("offset")) || 0, 0), MAX_OFFSET);
  const limit = Math.min(Math.max(Number(params.get("limit")) || 12, 1), MAX_LIMIT);
  const genreParam = params.get("genre");
  const genre = GENRES.some((g) => g.slug === genreParam) ? (genreParam ?? undefined) : undefined;
  if (!isDatabaseConfigured()) return NextResponse.json({ sets: [], hasMore: false });
  const sets = await listPublishedSets(getDb(), limit + 1, offset, { genre });
  return NextResponse.json(
    { sets: sets.slice(0, limit), hasMore: sets.length > limit },
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
}
