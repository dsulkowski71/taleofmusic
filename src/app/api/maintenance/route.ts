import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured, serverEnv } from "@/config/env.server";
import { getDb } from "@/server/db/client";
import { purgeViewTraces } from "@/server/engagement/engagement";
import { purgeExpiredYoutubeData } from "@/server/maintenance/platform-data";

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
 * Daily housekeeping, called by the hosting's cron with "Authorization: Bearer <token>":
 * removes platform data that may not be kept longer (YouTube API policy) and yesterday's
 * play-counting salts and visitor hashes.
 */
export async function POST(request: NextRequest) {
  if (!authorized(request)) return new NextResponse("Not found", { status: 404 });
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "No database" }, { status: 503 });
  const purged = await purgeExpiredYoutubeData(getDb());
  const viewTraces = await purgeViewTraces(getDb());
  return NextResponse.json(
    { ok: true, purgedYoutubeSources: purged, purgedViewTraces: viewTraces },
    { headers: { "Cache-Control": "no-store" } },
  );
}
