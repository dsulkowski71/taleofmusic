import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured, serverEnv } from "@/config/env.server";
import { getDb } from "@/server/db/client";
import { purgeFoundTitles, runDiscovery } from "@/server/discovery/discovery";
import { purgeViewTraces } from "@/server/engagement/engagement";
import { purgeExpiredYoutubeData } from "@/server/maintenance/platform-data";
import {
  purgeExpiredMoments,
  refreshCommentInsights,
  setsDueForComments,
} from "@/server/community/comment-insights";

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
  const db = getDb();
  const purged = await purgeExpiredYoutubeData(db);
  const viewTraces = await purgeViewTraces(db);
  const purgedMoments = await purgeExpiredMoments(db);
  // Keep comment counts fresh (and within the 30-day limit): the oldest ten each day.
  let commentsRead = 0;
  if (serverEnv.YOUTUBE_API_KEY) {
    for (const setId of await setsDueForComments(db, 10)) {
      try {
        await refreshCommentInsights(db, setId, { youtubeApiKey: serverEnv.YOUTUBE_API_KEY });
        commentsRead += 1;
      } catch (error) {
        console.error("[maintenance] comments", error);
      }
    }
  }
  // New sets from the watched channels (a limited round; the rest follows tomorrow).
  let discovery = null;
  try {
    await purgeFoundTitles(db);
    discovery = await runDiscovery(
      db,
      {
        fetchEnabled: serverEnv.SET_IMPORT_FETCH_ENABLED,
        youtubeApiKey: serverEnv.YOUTUBE_API_KEY,
      },
      { sources: 40, uploads: 30, seconds: 35 },
    );
  } catch (error) {
    console.error("[maintenance] discovery", error);
  }
  return NextResponse.json(
    {
      ok: true,
      discovery,
      purgedYoutubeSources: purged,
      purgedViewTraces: viewTraces,
      purgedMoments,
      commentsRead,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
