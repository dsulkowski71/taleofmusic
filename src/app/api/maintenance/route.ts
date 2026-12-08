import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured, serverEnv } from "@/config/env.server";
import { getDb } from "@/server/db/client";
import { purgeFoundTitles, reviveOlderUploads, runDiscovery } from "@/server/discovery/discovery";
import { markReleased, pickSetsToRelease } from "@/server/seo/index-release";
import {
  fixPerformerNames,
  fixSetTitles,
  recheckThinPages,
  refineSetPerformers,
} from "@/server/catalog/performer-cleanup";
import {
  dropNonNameCredits,
  fixCreditNames,
  fixIdTitledRows,
  fixNumberedArtistRows,
  fixOddArtistSets,
} from "@/server/catalog/tracks";
import { refreshSetPages } from "@/server/sets/set-service";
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
  const startedAt = Date.now();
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
    // Older uploads come back a few at a time, biggest festivals and DJs first.
    await reviveOlderUploads(db).catch((error: unknown) =>
      console.error("[maintenance] revive older uploads", error),
    );
    discovery = await runDiscovery(
      db,
      {
        fetchEnabled: serverEnv.SET_IMPORT_FETCH_ENABLED,
        youtubeApiKey: serverEnv.YOUTUBE_API_KEY,
      },
      // Gentle on the shared hosting: one upload at a time, short runs.
      { sources: 25, uploads: 15, seconds: 25, parallel: 1 },
    );
  } catch (error) {
    console.error("[maintenance] discovery", error);
  }
  // Rows whose artist still holds a track number and time ("01 00:01 Artist").
  let fixedRows = 0;
  const cleanupErrors: string[] = [];
  const cleanups: [string, () => Promise<number>][] = [
    // First: cheap bulk updates that keep indexing in line with the rules.
    ["thin pages", () => recheckThinPages(db)],
    ["numbered artists", () => fixNumberedArtistRows(db)],
    ["ID titles", () => fixIdTitledRows(db)],
    ["odd artists", () => fixOddArtistSets(db)],
    ["non-name credits", () => dropNonNameCredits(db)],
    ["credit names", () => fixCreditNames(db)],
    ["performer names", () => fixPerformerNames(db)],
    ["set titles", () => fixSetTitles(db)],
    ["set performers", () => refineSetPerformers(db)],
  ];
  for (const [name, run] of cleanups) {
    if (name !== "thin pages" && Date.now() - startedAt > 45_000) break;
    try {
      fixedRows += await run();
    } catch (error) {
      console.error(`[maintenance] ${name}`, error);
      cleanupErrors.push(
        `${name}: ${error instanceof Error ? error.message.slice(0, 200) : "failed"}`,
      );
    }
  }

  // Gradual opening to search engines: today's best sets, and the pages that follow from them.
  let released = 0;
  try {
    const ids = await pickSetsToRelease(db);
    const until = Date.now() + 50_000;
    for (const id of ids) {
      if (Date.now() > until) break;
      await refreshSetPages(db, id);
      await markReleased(db, id);
      released++;
    }
  } catch (error) {
    console.error("[maintenance] index release", error);
  }
  return NextResponse.json(
    {
      ok: true,
      released,
      fixedRows,
      cleanupErrors,
      discovery,
      purgedYoutubeSources: purged,
      purgedViewTraces: viewTraces,
      purgedMoments,
      commentsRead,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
