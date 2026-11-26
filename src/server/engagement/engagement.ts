import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, gte, lt, sql } from "drizzle-orm";
import { z } from "zod";
import {
  djSets,
  idRequests,
  momentPlays,
  setDailyViews,
  setLikes,
  trackLikes,
  tracks,
  viewSalts,
  viewSeen,
} from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

/** Crawlers, link previews and monitoring tools: their requests are not plays. */
const BOT_AGENT =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|discord|curl|wget|python|java\/|go-http|headless|lighthouse|monitor/i;

export function isLikelyBot(userAgent: string | null): boolean {
  return !userAgent || userAgent.length < 10 || BOT_AGENT.test(userAgent);
}

/** UTC day as YYYY-MM-DD. */
export function utcDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

async function saltOf(db: DbExecutor, day: string): Promise<string> {
  await db
    .insert(viewSalts)
    .values({ day, salt: randomBytes(32).toString("hex") })
    .onConflictDoNothing();
  const [row] = await db.select().from(viewSalts).where(eq(viewSalts.day, day));
  if (!row) throw new Error("No view salt.");
  return row.salt;
}

/**
 * Counts one play of a published set: at most once per visitor per set per day. The address
 * and browser are only mixed into a one-way hash with today's random salt — never stored.
 */
export async function recordSetView(
  db: DbExecutor,
  input: { setId: string; address: string; userAgent: string | null; now?: Date },
): Promise<"counted" | "seen" | "ignored"> {
  if (!z.uuid().safeParse(input.setId).success || isLikelyBot(input.userAgent)) return "ignored";
  const [set] = await db
    .select({ visibility: djSets.visibility })
    .from(djSets)
    .where(eq(djSets.id, input.setId));
  if (set?.visibility !== "published") return "ignored";

  const day = utcDay(input.now);
  const salt = await saltOf(db, day);
  const hash = createHash("sha256")
    .update(`${salt}|${input.setId}|${input.address}|${input.userAgent ?? ""}`)
    .digest("hex");
  const fresh = await db
    .insert(viewSeen)
    .values({ hash, day })
    .onConflictDoNothing()
    .returning({ hash: viewSeen.hash });
  if (fresh.length === 0) return "seen";
  await db
    .insert(setDailyViews)
    .values({ djSetId: input.setId, day, views: 1 })
    .onConflictDoUpdate({
      target: [setDailyViews.djSetId, setDailyViews.day],
      set: { views: sql`${setDailyViews.views} + 1` },
    });
  return "counted";
}

/** Deletes salts and visitor hashes older than yesterday (daily maintenance). */
export async function purgeViewTraces(db: DbExecutor, now = new Date()): Promise<number> {
  const yesterday = utcDay(new Date(now.getTime() - 24 * 3600_000));
  const removed = await db
    .delete(viewSeen)
    .where(lt(viewSeen.day, yesterday))
    .returning({ hash: viewSeen.hash });
  await db.delete(viewSalts).where(lt(viewSalts.day, yesterday));
  return removed.length;
}

/** Plays of a set in the last `days` days. */
export async function setViews(db: DbExecutor, setId: string, days = 30): Promise<number> {
  const since = utcDay(new Date(Date.now() - (days - 1) * 24 * 3600_000));
  const [row] = await db
    .select({ n: sql<number>`coalesce(sum(${setDailyViews.views}), 0)`.mapWith(Number) })
    .from(setDailyViews)
    .where(and(eq(setDailyViews.djSetId, setId), gte(setDailyViews.day, since)));
  return row?.n ?? 0;
}

/* ---------- Likes ---------- */

export type LikeKind = "set" | "track";

/** Like or unlike. Liking twice is harmless; only published sets and tracks can be liked. */
export async function setLike(
  db: DbExecutor,
  userId: string,
  kind: LikeKind,
  targetId: string,
  liked: boolean,
): Promise<{ ok: true; likes: number } | { ok: false; message: string }> {
  if (!z.uuid().safeParse(targetId).success) return { ok: false, message: "Not found." };
  if (kind === "set") {
    const [set] = await db
      .select({ visibility: djSets.visibility })
      .from(djSets)
      .where(eq(djSets.id, targetId));
    if (set?.visibility !== "published") return { ok: false, message: "Not found." };
    if (liked) {
      await db.insert(setLikes).values({ userId, djSetId: targetId }).onConflictDoNothing();
    } else {
      await db
        .delete(setLikes)
        .where(and(eq(setLikes.userId, userId), eq(setLikes.djSetId, targetId)));
    }
  } else {
    const [track] = await db
      .select({ visibility: tracks.visibility })
      .from(tracks)
      .where(eq(tracks.id, targetId));
    if (track?.visibility !== "published") return { ok: false, message: "Not found." };
    if (liked) {
      await db.insert(trackLikes).values({ userId, trackId: targetId }).onConflictDoNothing();
    } else {
      await db
        .delete(trackLikes)
        .where(and(eq(trackLikes.userId, userId), eq(trackLikes.trackId, targetId)));
    }
  }
  return { ok: true, likes: await likeCount(db, kind, targetId) };
}

export async function likeCount(db: DbExecutor, kind: LikeKind, targetId: string) {
  const [row] =
    kind === "set"
      ? await db.select({ n: count() }).from(setLikes).where(eq(setLikes.djSetId, targetId))
      : await db.select({ n: count() }).from(trackLikes).where(eq(trackLikes.trackId, targetId));
  return row?.n ?? 0;
}

export async function hasLiked(db: DbExecutor, userId: string, kind: LikeKind, targetId: string) {
  const [row] =
    kind === "set"
      ? await db
          .select({ id: setLikes.djSetId })
          .from(setLikes)
          .where(and(eq(setLikes.userId, userId), eq(setLikes.djSetId, targetId)))
      : await db
          .select({ id: trackLikes.trackId })
          .from(trackLikes)
          .where(and(eq(trackLikes.userId, userId), eq(trackLikes.trackId, targetId)));
  return Boolean(row);
}

/** The member's saved (liked) sets and tracks, newest first. Only what is still public. */
export async function savedItems(db: DbExecutor, userId: string, limit = 200) {
  const [sets, savedTracks] = await Promise.all([
    db
      .select({ slug: djSets.slug, title: djSets.displayTitle, savedAt: setLikes.createdAt })
      .from(setLikes)
      .innerJoin(djSets, eq(djSets.id, setLikes.djSetId))
      .where(and(eq(setLikes.userId, userId), eq(djSets.visibility, "published")))
      .orderBy(desc(setLikes.createdAt))
      .limit(limit),
    db
      .select({
        slug: tracks.slug,
        title: tracks.title,
        version: tracks.version,
        savedAt: trackLikes.createdAt,
      })
      .from(trackLikes)
      .innerJoin(tracks, eq(tracks.id, trackLikes.trackId))
      .where(and(eq(trackLikes.userId, userId), eq(tracks.visibility, "published")))
      .orderBy(desc(trackLikes.createdAt))
      .limit(limit),
  ]);
  return { sets, tracks: savedTracks };
}

/**
 * One visitor saying "I want to know this track too" about an ID of a published set: counted at
 * most once per visitor per ID per day, without storing the address. Returns the new total.
 */
export async function recordIdRequest(
  db: DbExecutor,
  input: { setId: string; position: number; address: string; userAgent: string | null; now?: Date },
): Promise<{ status: "counted" | "seen" | "ignored"; asks: number }> {
  if (
    !z.uuid().safeParse(input.setId).success ||
    !Number.isInteger(input.position) ||
    input.position < 1 ||
    input.position > 2000 ||
    isLikelyBot(input.userAgent)
  ) {
    return { status: "ignored", asks: 0 };
  }
  const { rows } = await db.execute<{ ok: number }>(sql`
    SELECT 1 AS ok FROM tracklist_entries e
    JOIN dj_sets s ON s.id = e.dj_set_id AND s.visibility = 'published'
    WHERE e.dj_set_id = ${input.setId} AND e.position = ${input.position}
      AND e.identification = 'unidentified'`);
  if (rows.length === 0) return { status: "ignored", asks: 0 };

  const day = utcDay(input.now);
  const salt = await saltOf(db, day);
  const hash = createHash("sha256")
    .update(
      `${salt}|ask|${input.setId}|${input.position}|${input.address}|${input.userAgent ?? ""}`,
    )
    .digest("hex");
  const fresh = await db
    .insert(viewSeen)
    .values({ hash, day })
    .onConflictDoNothing()
    .returning({ hash: viewSeen.hash });
  if (fresh.length === 0) {
    const [row] = await db
      .select({ asks: idRequests.asks })
      .from(idRequests)
      .where(and(eq(idRequests.djSetId, input.setId), eq(idRequests.position, input.position)));
    return { status: "seen", asks: row?.asks ?? 0 };
  }
  const [row] = await db
    .insert(idRequests)
    .values({ djSetId: input.setId, position: input.position, asks: 1 })
    .onConflictDoUpdate({
      target: [idRequests.djSetId, idRequests.position],
      set: { asks: sql`${idRequests.asks} + 1`, updatedAt: sql`now()` },
    })
    .returning({ asks: idRequests.asks });
  return { status: "counted", asks: row?.asks ?? 1 };
}

/**
 * One listen to a track inside a published set (by set address and the track's start time),
 * counted once per visitor per moment per day without storing the address.
 */
export async function recordMomentPlay(
  db: DbExecutor,
  input: { slug: string; seconds: number; address: string; userAgent: string | null; now?: Date },
): Promise<"counted" | "seen" | "ignored"> {
  if (
    !/^[a-z0-9-]{1,200}$/.test(input.slug) ||
    !Number.isInteger(input.seconds) ||
    input.seconds < 0 ||
    input.seconds > 48 * 3600 ||
    isLikelyBot(input.userAgent)
  ) {
    return "ignored";
  }
  const { rows } = await db.execute<{ set_id: string; position: number }>(sql`
    SELECT s.id AS set_id, e.position FROM dj_sets s
    JOIN tracklist_entries e ON e.dj_set_id = s.id AND e.start_seconds = ${input.seconds}
    WHERE s.slug = ${input.slug} AND s.visibility = 'published'
    ORDER BY e.position LIMIT 1`);
  const moment = rows[0];
  if (!moment) return "ignored";
  const day = utcDay(input.now);
  const salt = await saltOf(db, day);
  const hash = createHash("sha256")
    .update(
      `${salt}|play|${moment.set_id}|${moment.position}|${input.address}|${input.userAgent ?? ""}`,
    )
    .digest("hex");
  const fresh = await db
    .insert(viewSeen)
    .values({ hash, day })
    .onConflictDoNothing()
    .returning({ hash: viewSeen.hash });
  if (fresh.length === 0) return "seen";
  await db
    .insert(momentPlays)
    .values({ djSetId: moment.set_id, position: moment.position, day, plays: 1 })
    .onConflictDoUpdate({
      target: [momentPlays.djSetId, momentPlays.position, momentPlays.day],
      set: { plays: sql`${momentPlays.plays} + 1` },
    });
  return "counted";
}
