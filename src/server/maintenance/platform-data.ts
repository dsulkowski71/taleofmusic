import { and, eq, isNotNull, lt, or, sql } from "drizzle-orm";
import { setSources } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

/** YouTube API data (titles, descriptions…) may be kept for at most 30 days without a refresh. */
export const YOUTUBE_DATA_MAX_DAYS = 30;

/**
 * Removes YouTube-provided texts older than 30 days. The public page never used them (the set's
 * own name and tracklist are the editor's work); the thumbnail is replaced by the standard
 * image address derived from the video id, which is not API data.
 */
export async function purgeExpiredYoutubeData(db: DbExecutor, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - YOUTUBE_DATA_MAX_DAYS * 24 * 3600 * 1000);
  const rows = await db
    .update(setSources)
    .set({
      originalTitle: null,
      originalDescription: null,
      thumbnailUrl: sql`'https://i.ytimg.com/vi/' || ${setSources.externalId} || '/hqdefault.jpg'`,
    })
    .where(
      and(
        eq(setSources.platform, "youtube"),
        lt(sql`COALESCE(${setSources.fetchedAt}, ${setSources.createdAt})`, cutoff),
        or(isNotNull(setSources.originalTitle), isNotNull(setSources.originalDescription)),
      ),
    )
    .returning({ id: setSources.id });
  return rows.length;
}
