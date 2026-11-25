import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { EditorEntry, EditorSource, SetFormValues } from "@/features/set-editor/schema";
import { signIn, signUp } from "@/server/auth/accounts";
import {
  addEvidence,
  createSubmission,
  getSubmissionDetail,
  listModerationQueue,
  moderateSubmission,
  SUBMISSIONS_PER_HOUR,
  voteOnSubmission,
} from "@/server/community/submissions";
import { submissionEvents, submissions, tracklistEntries, tracks } from "@/server/db/schema";
import { publishSet, saveSet } from "@/server/sets/set-service";
import { createTestDb } from "../../../tests/db/helpers";

// Synthetic accounts and sets only.
const { db, pool } = createTestDb();
afterAll(() => pool.end());

const tag = `${process.pid}`;
const moderator = { userId: null, role: "admin" as const };
let setId = "";
let alice = "";
let bob = "";

const row = (artist: string, title: string, timestamp: string, isId = false): EditorEntry => ({
  timestamp,
  artist,
  title,
  version: "",
  isId,
  verified: false,
  raw: "",
});

const source: EditorSource = {
  platform: "mixcloud",
  externalId: `community-dj/show-${tag}`,
  canonicalUrl: `https://www.mixcloud.com/community-dj/show-${tag}/`,
  title: null,
  description: null,
  uploader: null,
  durationSeconds: null,
  uploadedAt: null,
  thumbnailUrl: null,
};

async function account(name: string) {
  const result = await signUp(db, {
    displayName: name,
    email: `${name.toLowerCase()}@example.com`,
    password: "a-long-test-password",
  });
  if (!result.ok) throw new Error(result.message);
  return result.userId;
}

const suggestion = (overrides: Record<string, unknown> = {}) => ({
  setId,
  kind: "identification",
  position: 2,
  timestamp: "",
  artist: `Hidden Gem Artist ${tag}`,
  title: `Hidden Gem ${tag}`,
  version: "",
  details: "Heard it in the label's showcase.",
  evidenceUrl: "https://example.com/track",
  ...overrides,
});

beforeAll(async () => {
  const form: SetFormValues = {
    displayTitle: `Community Set ${tag}`,
    performers: `Community DJ ${tag}`,
    performedOn: "",
    entries: [
      row("Opener", "First Tune", "0:00"),
      row("", "", "4:30", true),
      row("Wrong Artist", "Second Tune", "9:00"),
      row("Closer", "Last Tune", "20:00"),
    ],
  };
  const saved = await saveSet(db, { form, source });
  if (!saved.ok) throw new Error(saved.message);
  setId = saved.setId;
  await publishSet(db, setId);
  alice = await account(`Alice${tag}`);
  bob = await account(`Bob${tag}`);
});

describe("accounts", () => {
  it("refuses duplicate emails and wrong passwords with one message", async () => {
    expect(
      await signUp(db, {
        displayName: "Again",
        email: `alice${tag}@example.com`,
        password: "another-long-pass",
      }),
    ).toMatchObject({ ok: false });
    expect(
      await signIn(db, { email: `alice${tag}@example.com`, password: "wrong-password!" }),
    ).toEqual({
      ok: false,
      message: "Email or password is incorrect.",
    });
    expect(
      await signIn(db, { email: `nobody${tag}@example.com`, password: "whatever-pass" }),
    ).toEqual({
      ok: false,
      message: "Email or password is incorrect.",
    });
    expect(
      (await signIn(db, { email: `ALICE${tag}@example.com`, password: "a-long-test-password" })).ok,
    ).toBe(true);
  });
});

describe("submission life cycle", () => {
  let id = "";

  it("creates an ID suggestion with an audit entry and evidence", async () => {
    const result = await createSubmission(db, { id: alice }, suggestion());
    if (!result.ok) throw new Error(result.message);
    id = result.submissionId;
    const detail = await getSubmissionDetail(db, id, { userId: alice });
    expect(detail).toMatchObject({ status: "submitted", position: 2, startSeconds: 270 });
    expect(detail?.events.map((e) => e.action)).toEqual(["created"]);
    expect(detail?.evidence).toHaveLength(1);
    // Someone else can't read it from their account.
    expect(await getSubmissionDetail(db, id, { userId: bob })).toBeNull();
  });

  it("refuses the same suggestion twice and IDs on rows that aren't IDs", async () => {
    expect((await createSubmission(db, { id: bob }, suggestion())).ok).toBe(false);
    const notId = await createSubmission(db, { id: bob }, suggestion({ position: 1 }));
    expect(notId).toMatchObject({ ok: false, field: "position" });
  });

  it("takes a suggestion from a visitor without an account", async () => {
    const result = await createSubmission(
      db,
      null,
      suggestion({
        kind: "correction",
        position: 1,
        artist: "",
        title: `Guest Fix ${tag}`,
        details: "",
      }),
    );
    if (!result.ok) throw new Error(result.message);
    const detail = await getSubmissionDetail(db, result.submissionId);
    expect(detail).toMatchObject({
      status: "submitted",
      submitter: { id: null, displayName: "a visitor" },
    });
    expect(detail?.events[0]?.actor).toBe("Visitor");
  });

  it("counts votes but never changes the status or the tracklist", async () => {
    expect((await voteOnSubmission(db, { id: alice }, id, 1)).ok).toBe(false); // own suggestion
    for (let i = 0; i < 5; i += 1) {
      const voter = await account(`Voter${i}x${tag}`);
      expect((await voteOnSubmission(db, { id: voter }, id, 1)).ok).toBe(true);
    }
    const detail = await getSubmissionDetail(db, id);
    expect(detail?.votes.up).toBe(5);
    expect(detail?.status).toBe("submitted");
    const [entry] = await db
      .select()
      .from(tracklistEntries)
      .where(and(eq(tracklistEntries.djSetId, setId), eq(tracklistEntries.position, 2)));
    expect(entry).toMatchObject({ identification: "unidentified", officiallyConfirmed: false });
  });

  it("asks for evidence, takes it, then accepts — without official confirmation", async () => {
    expect(
      (
        await moderateSubmission(
          db,
          { userId: alice, role: "user" },
          { submissionId: id, action: "accept", note: "" },
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await moderateSubmission(db, moderator, {
          submissionId: id,
          action: "ask_evidence",
          note: "Which label?",
        })
      ).ok,
    ).toBe(true);
    expect(
      (
        await addEvidence(
          db,
          { id: alice },
          { submissionId: id, url: "", note: "Out on Example Records" },
        )
      ).ok,
    ).toBe(true);
    let detail = await getSubmissionDetail(db, id, { userId: alice });
    expect(detail?.status).toBe("under_review");
    expect(detail?.events.find((e) => e.note === "Which label?")?.actor).toBe("Moderator");

    const accepted = await db.transaction((tx) =>
      moderateSubmission(tx, moderator, { submissionId: id, action: "accept", note: "Thanks!" }),
    );
    expect(accepted.ok).toBe(true);
    const [entry] = await db
      .select()
      .from(tracklistEntries)
      .where(and(eq(tracklistEntries.djSetId, setId), eq(tracklistEntries.position, 2)));
    expect(entry).toMatchObject({
      rawTitle: `Hidden Gem ${tag}`,
      identification: "identified",
      officiallyConfirmed: false,
    });
    const [track] = await db
      .select()
      .from(tracks)
      .where(eq(tracks.id, entry?.trackId ?? ""));
    expect(track?.title).toBe(`Hidden Gem ${tag}`);

    detail = await getSubmissionDetail(db, id, { userId: alice });
    expect(detail?.events.map((e) => [e.action, e.toStatus])).toEqual([
      ["created", "submitted"],
      ["status_changed", "needs_evidence"],
      ["evidence_added", "under_review"],
      ["status_changed", "accepted"],
    ]);
    // Closed: no more evidence, votes or decisions.
    expect(
      (await addEvidence(db, { id: alice }, { submissionId: id, url: "", note: "more" })).ok,
    ).toBe(false);
    expect(
      (await moderateSubmission(db, moderator, { submissionId: id, action: "reject", note: "x" }))
        .ok,
    ).toBe(false);
  });

  it("inserts an accepted missing track in time order", async () => {
    const result = await createSubmission(
      db,
      { id: bob },
      suggestion({
        kind: "missing_track",
        position: undefined,
        timestamp: "12:00",
        artist: "Middle",
        title: `Bridge ${tag}`,
      }),
    );
    if (!result.ok) throw new Error(result.message);
    await db.transaction((tx) =>
      moderateSubmission(tx, moderator, {
        submissionId: result.submissionId,
        action: "accept",
        note: "",
      }),
    );
    const rows = await db
      .select({ position: tracklistEntries.position, title: tracklistEntries.rawTitle })
      .from(tracklistEntries)
      .where(eq(tracklistEntries.djSetId, setId))
      .orderBy(tracklistEntries.position);
    expect(rows.map((r) => r.title)).toEqual([
      "First Tune",
      `Hidden Gem ${tag}`,
      "Second Tune",
      `Bridge ${tag}`,
      "Last Tune",
    ]);
  });

  it("marks duplicates and rejects with a note shown to the submitter", async () => {
    const first = await createSubmission(
      db,
      { id: alice },
      suggestion({ kind: "correction", position: 3, artist: "Right Artist", title: "Second Tune" }),
    );
    const second = await createSubmission(
      db,
      { id: bob },
      suggestion({
        kind: "correction",
        position: 3,
        artist: "Right Artist ",
        title: "Second Tune",
        version: "Original Mix",
      }),
    );
    if (!first.ok || !second.ok) throw new Error("setup");
    expect(
      (
        await moderateSubmission(db, moderator, {
          submissionId: second.submissionId,
          action: "duplicate",
          note: "",
          duplicateOfId: "",
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await moderateSubmission(db, moderator, {
          submissionId: second.submissionId,
          action: "duplicate",
          note: "Same as an earlier suggestion.",
          duplicateOfId: first.submissionId,
        })
      ).ok,
    ).toBe(true);
    expect(
      (
        await moderateSubmission(db, moderator, {
          submissionId: first.submissionId,
          action: "reject",
          note: "",
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await moderateSubmission(db, moderator, {
          submissionId: first.submissionId,
          action: "reject",
          note: "The video shows another artist.",
        })
      ).ok,
    ).toBe(true);
    const detail = await getSubmissionDetail(db, first.submissionId, { userId: alice });
    expect(detail?.status).toBe("rejected");
    expect(detail?.events.at(-1)?.note).toBe("The video shows another artist.");
    const queue = await listModerationQueue(db);
    expect(queue.find((q) => q.id === first.submissionId)).toBeUndefined();
    const events = await db
      .select()
      .from(submissionEvents)
      .where(eq(submissionEvents.submissionId, second.submissionId));
    expect(events.at(-1)).toMatchObject({ toStatus: "duplicate", actorRole: "admin" });
  });

  it("limits how many suggestions one member can send per hour", async () => {
    const spammer = await account(`Spammer${tag}`);
    let last: Awaited<ReturnType<typeof createSubmission>> | null = null;
    for (let i = 0; i <= SUBMISSIONS_PER_HOUR; i += 1) {
      last = await createSubmission(
        db,
        { id: spammer },
        suggestion({
          kind: "missing_track",
          position: undefined,
          timestamp: `${30 + i}:00`,
          title: `Spam ${i} ${tag}`,
        }),
      );
    }
    expect(last).toMatchObject({ ok: false });
    const [count] = await db
      .select({ n: submissions.id })
      .from(submissions)
      .where(eq(submissions.userId, spammer));
    expect(count).toBeTruthy();
  });
});
