import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { EditorEntry, EditorSource, SetFormValues } from "@/features/set-editor/schema";
import { signUp } from "@/server/auth/accounts";
import { mostLikedSets, mostViewedSets } from "@/server/charts/charts";
import {
  hasLiked,
  isLikelyBot,
  likeCount,
  purgeViewTraces,
  recordSetView,
  savedItems,
  setLike,
  setViews,
} from "@/server/engagement/engagement";
import { viewSalts, viewSeen } from "@/server/db/schema";
import { publishSet, saveSet } from "@/server/sets/set-service";
import { createTestDb } from "../../../tests/db/helpers";

// Plays without cookies or stored addresses; likes by members. Synthetic data.
const { db, pool } = createTestDb();
afterAll(() => pool.end());
const tag = `en${process.pid}`;
const browser = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";
let setId = "";
let draftId = "";

const row = (title: string): EditorEntry => ({
  timestamp: "",
  artist: "A",
  title,
  version: "",
  isId: false,
  verified: false,
  raw: "",
});

async function save(n: number) {
  const source: EditorSource = {
    platform: "mixcloud",
    externalId: `engage-dj/${tag}-${n}`,
    canonicalUrl: `https://www.mixcloud.com/engage-dj/${tag}-${n}/`,
    title: null,
    description: null,
    uploader: null,
    durationSeconds: null,
    uploadedAt: null,
    thumbnailUrl: null,
  };
  const form: SetFormValues = {
    displayTitle: `Engage Set ${tag} ${n}`,
    performers: `Engage DJ ${tag}`,
    performedOn: "",
    entries: [row("One")],
  };
  const saved = await saveSet(db, { form, source });
  if (!saved.ok) throw new Error(saved.message);
  return saved.setId;
}

beforeAll(async () => {
  setId = await save(1);
  await publishSet(db, setId);
  draftId = await save(2);
});

describe("plays", () => {
  it("recognises bots and link previews", () => {
    expect(isLikelyBot(browser)).toBe(false);
    expect(isLikelyBot("Googlebot/2.1 (+http://www.google.com/bot.html)")).toBe(true);
    expect(isLikelyBot("facebookexternalhit/1.1")).toBe(true);
    expect(isLikelyBot(null)).toBe(true);
  });

  it("counts a visitor once a day, never stores the address, and ignores drafts and bots", async () => {
    const day1 = new Date("2026-01-10T10:00:00Z");
    const visit = (address: string, at = day1, ua: string | null = browser, id = setId) =>
      recordSetView(db, { setId: id, address, userAgent: ua, now: at });
    expect(await visit("203.0.113.7")).toBe("counted");
    expect(await visit("203.0.113.7")).toBe("seen");
    expect(await visit("203.0.113.8")).toBe("counted");
    expect(await visit("203.0.113.9", day1, "Googlebot/2.1")).toBe("ignored");
    expect(await visit("203.0.113.9", day1, browser, draftId)).toBe("ignored");
    expect(await visit("203.0.113.7", new Date("2026-01-11T09:00:00Z"))).toBe("counted");

    const traces = await db.select().from(viewSeen);
    expect(JSON.stringify(traces)).not.toContain("203.0.113");

    // Old salts and hashes go away; totals stay.
    await purgeViewTraces(db, new Date("2026-01-13T00:00:00Z"));
    expect((await db.select().from(viewSalts)).some((s) => s.day <= "2026-01-11")).toBe(false);
  });

  it("sums recent plays and ranks the set", async () => {
    const now = new Date();
    await recordSetView(db, { setId, address: "198.51.100.1", userAgent: browser, now });
    await recordSetView(db, { setId, address: "198.51.100.2", userAgent: browser, now });
    expect(await setViews(db, setId, 30)).toBe(2);
    const ranked = await mostViewedSets(db, { limit: 100 });
    expect(ranked.find((s) => s.title === `Engage Set ${tag} 1`)?.count).toBe(2);
  });
});

describe("likes", () => {
  it("likes once per member, can be undone, and ranks from three members", async () => {
    const members: string[] = [];
    for (const n of [1, 2, 3]) {
      const result = await signUp(db, {
        displayName: `Liker${n}${tag}`,
        email: `liker${n}-${tag}@example.com`,
        password: "a-long-test-password",
      });
      if (!result.ok) throw new Error(result.message);
      members.push(result.userId);
    }
    const [a, b, c] = members as [string, string, string];
    expect(await setLike(db, a, "set", setId, true)).toEqual({ ok: true, likes: 1 });
    expect(await setLike(db, a, "set", setId, true)).toEqual({ ok: true, likes: 1 });
    expect(await setLike(db, a, "set", draftId, true)).toMatchObject({ ok: false });
    expect(await hasLiked(db, a, "set", setId)).toBe(true);
    expect((await savedItems(db, a)).sets.map((s) => s.title)).toEqual([`Engage Set ${tag} 1`]);

    await setLike(db, b, "set", setId, true);
    expect(
      (await mostLikedSets(db, { limit: 100 })).some((s) => s.title === `Engage Set ${tag} 1`),
    ).toBe(false);
    await setLike(db, c, "set", setId, true);
    expect(
      (await mostLikedSets(db, { limit: 100 })).find((s) => s.title === `Engage Set ${tag} 1`)
        ?.count,
    ).toBe(3);
    expect(await setLike(db, a, "set", setId, false)).toEqual({ ok: true, likes: 2 });
    expect(await likeCount(db, "set", setId)).toBe(2);
  });
});
