import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { EditorEntry, EditorSource, SetFormValues } from "@/features/set-editor/schema";
import { signUp } from "@/server/auth/accounts";
import {
  createSubmission,
  getSubmissionDetail,
  listModerationQueue,
  listUserSubmissions,
  moderateSubmission,
  voteOnSubmission,
  withdrawSubmission,
} from "@/server/community/submissions";
import { submissions, tracklistEntries } from "@/server/db/schema";
import { getSetForEditor, publishSet, saveSet } from "@/server/sets/set-service";
import { createTestDb } from "../../../tests/db/helpers";

// Stage 12B: edits, missing tracks (±15 s), withdrawal, queues, official confirmation.
const { db, pool } = createTestDb();
afterAll(() => pool.end());

const tag = `c${process.pid}`;
const moderator = { userId: null, role: "admin" as const };
let setId = "";
let carol = "";
let dave = "";

const row = (artist: string, title: string, timestamp: string, extra: Partial<EditorEntry> = {}) =>
  ({
    timestamp,
    artist,
    title,
    version: "",
    isId: false,
    verified: false,
    raw: "",
    ...extra,
  }) as EditorEntry;

const source: EditorSource = {
  platform: "mixcloud",
  externalId: `contrib-dj/show-${tag}`,
  canonicalUrl: `https://www.mixcloud.com/contrib-dj/show-${tag}/`,
  title: null,
  description: null,
  uploader: null,
  durationSeconds: null,
  uploadedAt: null,
  thumbnailUrl: null,
};

const form = (entries: EditorEntry[]): SetFormValues => ({
  displayTitle: `Contrib Set ${tag}`,
  performers: `Contrib DJ ${tag}`,
  performedOn: "",
  entries,
});

async function account(name: string) {
  const result = await signUp(db, {
    displayName: name,
    email: `${name.toLowerCase()}@example.com`,
    password: "a-long-test-password",
  });
  if (!result.ok) throw new Error(result.message);
  return result.userId;
}

const base = (overrides: Record<string, unknown>) => ({
  setId,
  timestamp: "",
  artist: "",
  title: "",
  version: "",
  details: "Heard it on the label's radio show.",
  evidenceUrl: "",
  ...overrides,
});

beforeAll(async () => {
  const saved = await saveSet(db, {
    form: form([
      row("Opener", `Official Tune ${tag}`, "0:00", { verified: true, confirmed: true }),
      row("", "", "4:30", { isId: true }),
      row("Wrong Artist", `Second Tune ${tag}`, "9:00"),
      row("Closer", `Last Tune ${tag}`, "20:00"),
    ]),
    source,
  });
  if (!saved.ok) throw new Error(saved.message);
  setId = saved.setId;
  await publishSet(db, setId);
  carol = await account(`Carol${tag}`);
  dave = await account(`Dave${tag}`);
});

describe("official confirmation", () => {
  it("is kept when the editor saves the set again", async () => {
    const editor = await getSetForEditor(db, setId);
    expect(editor?.form.entries[0]).toMatchObject({ verified: true, confirmed: true });
    const again = await saveSet(db, { setId, form: editor!.form });
    expect(again.ok).toBe(true);
    const [first] = await db
      .select()
      .from(tracklistEntries)
      .where(eq(tracklistEntries.djSetId, setId))
      .orderBy(tracklistEntries.position)
      .limit(1);
    expect(first).toMatchObject({ officiallyConfirmed: true, identification: "identified" });
  });

  it("can't be set on a row that isn't verified", async () => {
    const { entrySchema } = await import("@/features/set-editor/schema");
    const result = entrySchema.safeParse(row("A", "B", "", { confirmed: true }));
    expect(result.success).toBe(false);
  });

  it("blocks suggestions on a confirmed row", async () => {
    const result = await createSubmission(
      db,
      { id: carol },
      base({ kind: "correction", position: 1, artist: "Someone Else" }),
    );
    expect(result).toMatchObject({ ok: false, field: "position" });
  });
});

describe("suggest an edit", () => {
  it("needs an explanation", async () => {
    const result = await createSubmission(
      db,
      { id: carol },
      base({ kind: "correction", position: 3, artist: "Right Artist", details: "" }),
    );
    expect(result).toMatchObject({ ok: false, field: "details" });
  });

  it("keeps the current title when only the artist changes, and refuses no change", async () => {
    const same = await createSubmission(
      db,
      { id: carol },
      base({ kind: "correction", position: 3, artist: "Wrong Artist" }),
    );
    expect(same).toMatchObject({ ok: false, message: expect.stringContaining("Change at least") });

    const result = await createSubmission(
      db,
      { id: carol },
      base({ kind: "correction", position: 3, artist: `Right Artist ${tag}` }),
    );
    if (!result.ok) throw new Error(result.message);
    const [saved] = await db
      .select()
      .from(submissions)
      .where(eq(submissions.id, result.submissionId));
    expect(saved).toMatchObject({
      proposedArtist: `Right Artist ${tag}`,
      proposedTitle: `Second Tune ${tag}`,
    });
    // Nothing changes in the tracklist before a moderator accepts.
    const [entry] = await db
      .select()
      .from(tracklistEntries)
      .where(eq(tracklistEntries.djSetId, setId))
      .orderBy(tracklistEntries.position)
      .offset(2)
      .limit(1);
    expect(entry?.rawArtist).toBe("Wrong Artist");
  });

  it("can change only the start time", async () => {
    const result = await createSubmission(
      db,
      { id: dave },
      base({ kind: "correction", position: 4, timestamp: "19:45" }),
    );
    expect(result.ok).toBe(true);
  });
});

describe("missing a track", () => {
  it("blocks another suggestion within 15 seconds, allows one further away", async () => {
    const first = await createSubmission(
      db,
      { id: carol },
      base({
        kind: "missing_track",
        timestamp: "12:00",
        artist: "Gap Artist",
        title: `Gap ${tag}`,
      }),
    );
    expect(first.ok).toBe(true);
    const near = await createSubmission(
      db,
      { id: dave },
      base({ kind: "missing_track", timestamp: "12:14", artist: "Other", title: `Other ${tag}` }),
    );
    expect(near).toMatchObject({ ok: false, field: "timestamp" });
    const exactEdge = await createSubmission(
      db,
      { id: dave },
      base({ kind: "missing_track", timestamp: "11:45", artist: "Other", title: `Edge ${tag}` }),
    );
    expect(exactEdge).toMatchObject({ ok: false, field: "timestamp" });
    const far = await createSubmission(
      db,
      { id: dave },
      base({ kind: "missing_track", timestamp: "12:16", artist: "Other", title: `Far ${tag}` }),
    );
    expect(far.ok).toBe(true);
  });

  it("needs a time", async () => {
    const result = await createSubmission(
      db,
      { id: carol },
      base({ kind: "missing_track", artist: "A", title: "B" }),
    );
    expect(result).toMatchObject({ ok: false, field: "timestamp" });
  });
});

describe("withdrawing", () => {
  it("lets only the submitter withdraw an open suggestion, and records it", async () => {
    const created = await createSubmission(
      db,
      { id: carol },
      base({ kind: "identification", position: 2, artist: "Mystery", title: `Mystery ${tag}` }),
    );
    if (!created.ok) throw new Error(created.message);
    expect(await withdrawSubmission(db, { id: dave }, created.submissionId)).toMatchObject({
      ok: false,
    });
    expect(await withdrawSubmission(db, { id: carol }, "not-a-uuid")).toMatchObject({ ok: false });
    expect(await withdrawSubmission(db, { id: carol }, created.submissionId)).toEqual({ ok: true });

    const detail = await getSubmissionDetail(db, created.submissionId, { userId: carol });
    expect(detail?.status).toBe("withdrawn");
    expect(detail?.events.at(-1)).toMatchObject({ toStatus: "withdrawn" });
    // Closed now: no second withdrawal, no votes, no moderation.
    expect(await withdrawSubmission(db, { id: carol }, created.submissionId)).toMatchObject({
      ok: false,
    });
    expect(await voteOnSubmission(db, { id: dave }, created.submissionId, 1)).toMatchObject({
      ok: false,
    });
    expect(
      await moderateSubmission(db, moderator, {
        submissionId: created.submissionId,
        action: "accept",
        note: "",
      }),
    ).toMatchObject({ ok: false });
  });
});

describe("queues", () => {
  it("splits IDs from edits and missing tracks, and searches", async () => {
    const ids = await listModerationQueue(db, { queue: "ids", q: tag });
    const edits = await listModerationQueue(db, { queue: "edits", q: tag });
    expect(ids.every((s) => s.kind === "identification")).toBe(true);
    expect(edits.length).toBeGreaterThanOrEqual(3);
    expect(edits.every((s) => s.kind !== "identification")).toBe(true);
    const found = await listModerationQueue(db, { queue: "edits", q: `gap ${tag}` });
    expect(found.map((s) => s.proposal.title)).toEqual([`Gap ${tag}`]);
    const withdrawn = await listModerationQueue(db, { status: "withdrawn", q: tag });
    expect(withdrawn).toHaveLength(1);
    expect(withdrawn.hasMore).toBe(false);
  });

  it("pages the member's own list", async () => {
    const mine = await listUserSubmissions(db, carol);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.hasMore).toBe(false);
  });
});

describe("play styles", () => {
  it("saves mashups and w/ rows, shows them publicly, and refuses w/ on the first row", async () => {
    const { getPublicSetBySlug } = await import("@/server/sets/public-sets");
    const { setFormSchema } = await import("@/features/set-editor/schema");
    const { topTracks } = await import("@/server/charts/charts");
    const bad = setFormSchema.safeParse(form([row("A", "B", "0:00", { withPrevious: true })]));
    expect(bad.success).toBe(false);

    const styled = await saveSet(db, {
      form: {
        ...form([
          row("Mash", `Base ${tag}`, "0:00", { verified: true, playStyle: "mashup" }),
          row("Vox", `Layer ${tag}`, "0:30", {
            verified: true,
            withPrevious: true,
            playStyle: "acapella",
          }),
          row("Plain", `Plain ${tag}`, "3:00"),
        ]),
        displayTitle: `Styled Set ${tag}`,
      },
      source: {
        ...source,
        externalId: `styled-${tag}`,
        canonicalUrl: `https://www.mixcloud.com/contrib-dj/styled-${tag}/`,
      },
    });
    if (!styled.ok) throw new Error(styled.message);
    await publishSet(db, styled.setId);
    const editor = await getSetForEditor(db, styled.setId);
    expect(editor?.form.entries.map((e) => [e.playStyle, e.withPrevious])).toEqual([
      ["mashup", false],
      ["acapella", true],
      ["standard", false],
    ]);
    const lookup = await getPublicSetBySlug(db, editor?.slug ?? "");
    if (lookup.kind !== "found") throw new Error("set");
    expect(lookup.set.entries[1]).toMatchObject({ playStyle: "acapella", withPrevious: true });
    const mashups = await topTracks(db, { limit: 100, mashups: true });
    expect(mashups.map((t) => t.title)).toContain(`Base ${tag}`);
    expect(mashups.map((t) => t.title)).not.toContain(`Layer ${tag}`);
  });
});
