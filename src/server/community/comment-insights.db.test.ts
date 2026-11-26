import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import {
  crowdForSet,
  purgeExpiredMoments,
  refreshCommentInsights,
} from "@/server/community/comment-insights";
import { idBoard } from "@/server/community/id-board";
import { djSets, setMoments, submissions } from "@/server/db/schema";
import type { Transport } from "@/server/import/safe-fetch";
import { publishSet, saveSet } from "@/server/sets/set-service";
import { getPublicSetBySlug } from "@/server/sets/public-sets";
import { createTestDb } from "../../../tests/db/helpers";

// Synthetic test data only.
const { db, pool } = createTestDb();
afterAll(() => pool.end());

const run = `${process.pid}-${Date.now()}`;
const videoId = `vid${Date.now().toString(36)}`.slice(0, 11).padEnd(11, "x");

const comments =
  (texts: string[]): Transport =>
  async () => ({
    status: 200,
    headers: {},
    body: JSON.stringify({
      items: texts.map((text) => ({
        snippet: { topLevelComment: { snippet: { textOriginal: text } } },
      })),
    }),
  });

describe("comments under a set", () => {
  it("count who asks about and who loves each moment, and turn answers into suggestions", async () => {
    const saved = await saveSet(db, {
      source: {
        platform: "youtube",
        externalId: videoId,
        canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
        title: "x",
        description: null,
        uploader: null,
        durationSeconds: 3600,
        uploadedAt: null,
        thumbnailUrl: null,
      },
      form: {
        displayTitle: `Comment DJ ${run} - Live`,
        performers: `Comment DJ ${run}`,
        performedOn: "",
        entries: [
          {
            timestamp: "0:00",
            artist: "Alpha",
            title: "One",
            version: "",
            isId: false,
            verified: false,
            raw: "",
          },
          {
            timestamp: "21:30",
            artist: "",
            title: "",
            version: "",
            isId: true,
            verified: false,
            raw: "",
          },
          {
            timestamp: "40:00",
            artist: "Beta",
            title: "Two",
            version: "",
            isId: false,
            verified: false,
            raw: "",
          },
        ],
      },
    });
    if (!saved.ok) throw new Error("save failed");
    await publishSet(db, saved.setId);

    const result = await refreshCommentInsights(db, saved.setId, {
      youtubeApiKey: "test-key-0123456789abcdef",
      transport: comments([
        "ID at 22:00?",
        "anyone know the track at 22:10",
        `22:00 is Gamma ${run} - Three`,
        "45:12 🔥🔥",
        "45:12 best moment",
      ]),
    });
    expect(result).toEqual({ moments: 3, suggestions: 1 });

    const [set] = await db.select().from(djSets).where(eq(djSets.id, saved.setId));
    const page = await getPublicSetBySlug(db, set!.slug);
    if (page.kind !== "found") throw new Error("set page missing");
    const crowd = await crowdForSet(db, saved.setId, page.set.entries);
    expect(crowd.rows[2]).toEqual({ asked: 2, loved: 0 });
    expect(crowd.rows[3]).toEqual({ asked: 0, loved: 2 });

    const [suggestion] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.djSetId, saved.setId));
    expect(suggestion).toMatchObject({ userId: null, proposedTitle: "Three", targetPosition: 2 });

    const board = await idBoard(db, 200);
    expect(board.cards.find((c) => c.setId === saved.setId)?.asking).toBe(2);

    // Reading again replaces the counts and doesn't duplicate the suggestion.
    await refreshCommentInsights(db, saved.setId, {
      youtubeApiKey: "test-key-0123456789abcdef",
      transport: comments([`22:00 is Gamma ${run} - Three`]),
    });
    expect(await db.select().from(setMoments).where(eq(setMoments.djSetId, saved.setId))).toEqual(
      [],
    );
    expect(
      await db.select().from(submissions).where(eq(submissions.djSetId, saved.setId)),
    ).toHaveLength(1);

    // YouTube data goes after 30 days.
    await refreshCommentInsights(db, saved.setId, {
      youtubeApiKey: "test-key-0123456789abcdef",
      transport: comments(["45:12 🔥"]),
    });
    await purgeExpiredMoments(db, new Date(Date.now() + 31 * 24 * 3600 * 1000));
    expect(await db.select().from(setMoments).where(eq(setMoments.djSetId, saved.setId))).toEqual(
      [],
    );
  });
});
