import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { EditorEntry, EditorSource, SetFormValues } from "@/features/set-editor/schema";
import { signUp } from "@/server/auth/accounts";
import {
  mostWantedIds,
  recentlyIdentified,
  topArtists,
  topContributors,
  topTracks,
} from "@/server/charts/charts";
import { createSubmission, moderateSubmission } from "@/server/community/submissions";
import { users } from "@/server/db/schema";
import { publishSet, saveSet } from "@/server/sets/set-service";
import { createTestDb } from "../../../tests/db/helpers";

// Charts count only published rows. Synthetic data.
const { db, pool } = createTestDb();
afterAll(() => pool.end());
const tag = `ch${process.pid}`;
const hit = `Chart Hit ${tag}`;
let firstSet = "";

const row = (artist: string, title: string, timestamp: string, extra: Partial<EditorEntry> = {}) =>
  ({
    timestamp,
    artist,
    title,
    version: "",
    isId: false,
    verified: true,
    raw: "",
    ...extra,
  }) as EditorEntry;

const source = (n: number): EditorSource => ({
  platform: "mixcloud",
  externalId: `chart-dj/${tag}-${n}`,
  canonicalUrl: `https://www.mixcloud.com/chart-dj/${tag}-${n}/`,
  title: null,
  description: null,
  uploader: null,
  durationSeconds: null,
  uploadedAt: null,
  thumbnailUrl: null,
});

async function publish(n: number, entries: EditorEntry[], publishIt = true) {
  const form: SetFormValues = {
    displayTitle: `Chart Set ${tag} ${n}`,
    performers: `Chart DJ ${tag}`,
    performedOn: "",
    entries,
  };
  const saved = await saveSet(db, { form, source: source(n) });
  if (!saved.ok) throw new Error(saved.message);
  if (publishIt) await publishSet(db, saved.setId);
  return saved.setId;
}

beforeAll(async () => {
  firstSet = await publish(1, [
    row("Hit Maker", hit, "0:00"),
    row("", "", "3:00", { isId: true, verified: false }),
  ]);
  await publish(2, [row("Hit Maker", hit, "0:00")]);
  // A draft set never counts.
  await publish(3, [row("Hit Maker", hit, "0:00")], false);
});

describe("charts", () => {
  it("counts a track once per published set (drafts don't count)", async () => {
    const top = await topTracks(db, { limit: 100 });
    expect(top.find((t) => t.title === hit)).toMatchObject({ sets: 2, artists: "Hit Maker" });
    const trending = await topTracks(db, { limit: 100, sinceDays: 30 });
    expect(trending.find((t) => t.title === hit)?.sets).toBe(2);
  });

  it("ranks the performer by published sets", async () => {
    const artists = await topArtists(db, 100);
    expect(artists.find((a) => a.name === `Chart DJ ${tag}`)?.sets).toBe(2);
  });

  it("lists wanted IDs, then the identified one, and public contributors only", async () => {
    const name = `Charter${tag}`;
    const signed = await signUp(db, {
      displayName: name,
      email: `${name.toLowerCase()}@example.com`,
      password: "a-long-test-password",
    });
    if (!signed.ok) throw new Error(signed.message);
    const created = await createSubmission(
      db,
      { id: signed.userId },
      {
        setId: firstSet,
        kind: "identification",
        position: 2,
        timestamp: "",
        artist: "Secret",
        title: `Secret ${tag}`,
        version: "",
        details: "Played on the label's radio show.",
        evidenceUrl: "",
      },
    );
    if (!created.ok) throw new Error(created.message);
    const wanted = await mostWantedIds(db, 100);
    expect(wanted.find((w) => w.setTitle === `Chart Set ${tag} 1`)).toMatchObject({
      position: 2,
      suggestions: 1,
    });

    await moderateSubmission(
      db,
      { userId: null, role: "admin" },
      { submissionId: created.submissionId, action: "accept", note: "" },
    );
    const recent = await recentlyIdentified(db, 100);
    expect(recent.find((r) => r.title === `Secret ${tag}`)).toMatchObject({ artist: "Secret" });
    expect((await mostWantedIds(db, 100)).some((w) => w.setTitle === `Chart Set ${tag} 1`)).toBe(
      false,
    );

    // Private profile: not listed.
    expect((await topContributors(db, { limit: 100 })).some((c) => c.name === name)).toBe(false);
    await db
      .update(users)
      .set({ profilePublic: true, profileSlug: `charter-${tag}` })
      .where(eq(users.id, signed.userId));
    expect((await topContributors(db, { limit: 100 })).find((c) => c.name === name)).toMatchObject({
      accepted: 1,
    });
  });
});
