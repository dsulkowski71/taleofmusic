import { and, asc, eq, isNotNull, lt, sql } from "drizzle-orm";
import { analyzeComments, crowdByPosition } from "@/features/set-editor/comment-insights";
import { youtubeAdapter } from "@/server/import/adapters/youtube";
import type { SourceMetadata } from "@/server/import/types";
import { djSets, idRequests, setMoments, setSources, tracklistEntries } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { createSubmission } from "@/server/community/submissions";
import { YOUTUBE_DATA_MAX_DAYS } from "@/server/maintenance/platform-data";

/** Marks suggestions that came from YouTube comments (and so expire like YouTube data). */
export const FROM_COMMENTS = "Suggested in the YouTube comments";

/**
 * Reads the comments under a published set's YouTube upload: stores how many people ask about
 * or love each moment, and turns answers to open IDs ("22:00 is Artist - Title") into
 * suggestions for the moderators. Returns null when there is nothing to read.
 */
export async function refreshCommentInsights(
  db: DbExecutor,
  setId: string,
  deps: {
    youtubeApiKey?: string;
    transport?: Parameters<typeof youtubeAdapter.fetchMetadata>[1]["fetchOptions"]["transport"];
  },
): Promise<{ moments: number; suggestions: number } | null> {
  if (!deps.youtubeApiKey) return null;
  const [set] = await db
    .select({ visibility: djSets.visibility })
    .from(djSets)
    .where(eq(djSets.id, setId));
  if (set?.visibility !== "published") return null;
  const [source] = await db
    .select({ url: setSources.url, duration: setSources.durationSeconds })
    .from(setSources)
    .where(and(eq(setSources.djSetId, setId), eq(setSources.platform, "youtube")))
    .orderBy(asc(setSources.createdAt))
    .limit(1);
  if (!source) return null;

  const comments = await youtubeAdapter.fetchComments!(
    new URL(source.url),
    { fetchOptions: { transport: deps.transport }, youtubeApiKey: deps.youtubeApiKey },
    { uploaderId: null } as SourceMetadata,
  );
  const { moments, answers } = analyzeComments(comments, source.duration);

  await db.delete(setMoments).where(eq(setMoments.djSetId, setId));
  if (moments.length > 0) {
    await db
      .insert(setMoments)
      .values(moments.slice(0, 500).map((m) => ({ djSetId: setId, ...m })));
  }

  // Answers for rows that are still IDs become suggestions (duplicates are refused).
  let suggestions = 0;
  if (answers.length > 0) {
    const entries = await db
      .select({
        position: tracklistEntries.position,
        startSeconds: tracklistEntries.startSeconds,
        identification: tracklistEntries.identification,
      })
      .from(tracklistEntries)
      .where(eq(tracklistEntries.djSetId, setId));
    for (const answer of answers.slice(0, 20)) {
      const rows = crowdByPosition(entries, [{ seconds: answer.seconds, asked: 1, loved: 0 }]);
      const position = [...rows.keys()][0];
      const entry = entries.find((e) => e.position === position);
      if (!entry || entry.identification !== "unidentified") continue;
      const result = await createSubmission(db, null, {
        setId,
        kind: "identification",
        position,
        artist: answer.artist,
        title: answer.title,
        version: answer.version ?? "",
        timestamp: "",
        evidenceUrl: "",
        website: "",
        details: `${FROM_COMMENTS} (${answer.mentions} ${answer.mentions === 1 ? "comment" : "comments"}).`,
      });
      if (result.ok) suggestions += 1;
    }
  }
  return { moments: moments.length, suggestions };
}

/** Moments for a set page, as counts per tracklist row, and when they were read. */
export async function crowdForSet(
  db: DbExecutor,
  setId: string,
  entries: readonly { position: number; startSeconds: number | null }[],
): Promise<{ rows: Record<number, { asked: number; loved: number }>; fetchedAt: Date | null }> {
  let moments: { seconds: number; asked: number; loved: number; fetchedAt: Date }[];
  try {
    moments = await db
      .select({
        seconds: setMoments.seconds,
        asked: setMoments.asked,
        loved: setMoments.loved,
        fetchedAt: setMoments.fetchedAt,
      })
      .from(setMoments)
      .where(eq(setMoments.djSetId, setId));
  } catch (error) {
    // The page never fails over comment counts (e.g. before the table's migration).
    console.error("[comments] could not load moments", error);
    return { rows: {}, fetchedAt: new Date() };
  }
  const fetchedAt = moments.reduce<Date | null>(
    (latest, m) => (!latest || m.fetchedAt > latest ? m.fetchedAt : latest),
    null,
  );
  const rows: Record<number, { asked: number; loved: number }> = Object.fromEntries(
    crowdByPosition(entries, moments),
  );
  // Plus visitors who pressed "I want to know too" here.
  try {
    const requests = await db
      .select({ position: idRequests.position, asks: idRequests.asks })
      .from(idRequests)
      .where(eq(idRequests.djSetId, setId));
    for (const r of requests) {
      const row = rows[r.position] ?? { asked: 0, loved: 0 };
      rows[r.position] = { ...row, asked: row.asked + r.asks };
    }
  } catch (error) {
    console.error("[comments] could not load ID requests", error);
  }
  return { rows, fetchedAt };
}

const lastTried = new Map<string, number>();
const RETRY_MS = 6 * 3600 * 1000;
const STALE_MS = 7 * 24 * 3600 * 1000;

/**
 * Whether a set page should re-read its comments now: counts older than a week (or none yet),
 * and not tried in the last six hours by this server process.
 */
export function shouldReadComments(setId: string, fetchedAt: Date | null, now = Date.now()) {
  if (fetchedAt && now - fetchedAt.getTime() < STALE_MS) return false;
  const tried = lastTried.get(setId);
  if (tried && now - tried < RETRY_MS) return false;
  lastTried.set(setId, now);
  return true;
}

/** Published YouTube sets whose comment counts are missing or getting old (oldest first). */
export async function setsDueForComments(db: DbExecutor, limit: number): Promise<string[]> {
  const { rows } = await db.execute<{ id: string }>(sql`
    SELECT s.id FROM dj_sets s
    WHERE s.visibility = 'published'
      AND EXISTS (SELECT 1 FROM set_sources ss WHERE ss.dj_set_id = s.id AND ss.platform = 'youtube')
    ORDER BY (SELECT MAX(m.fetched_at) FROM set_moments m WHERE m.dj_set_id = s.id) ASC NULLS FIRST,
      s.published_at DESC
    LIMIT ${limit}`);
  return rows.map((r) => r.id);
}

/** YouTube terms: counts from comments go after 30 days without a refresh. */
export async function purgeExpiredMoments(db: DbExecutor, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - YOUTUBE_DATA_MAX_DAYS * 24 * 3600 * 1000);
  const rows = await db
    .delete(setMoments)
    .where(and(isNotNull(setMoments.fetchedAt), lt(setMoments.fetchedAt, cutoff)))
    .returning({ seconds: setMoments.seconds });
  return rows.length;
}
