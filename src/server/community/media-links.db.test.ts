import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { EditorEntry, EditorSource, SetFormValues } from "@/features/set-editor/schema";
import { signUp } from "@/server/auth/accounts";
import {
  acceptedLinksBySlug,
  decideMediaLink,
  listPendingMediaLinks,
  submitMediaLink,
} from "@/server/community/media-links";
import { publishSet, saveSet } from "@/server/sets/set-service";
import { createTestDb } from "../../../tests/db/helpers";

// Media links on verified tracks; shown only after a decision. Synthetic data.
const { db, pool } = createTestDb();
afterAll(() => pool.end());
const tag = `ml${process.pid}`;
let setId = "";
let userId = "";
let trackSlug = "";

const row = (artist: string, title: string, extra: Partial<EditorEntry> = {}) =>
  ({
    timestamp: "",
    artist,
    title,
    version: "",
    isId: false,
    verified: true,
    raw: "",
    ...extra,
  }) as EditorEntry;

beforeAll(async () => {
  const source: EditorSource = {
    platform: "mixcloud",
    externalId: `media-dj/${tag}`,
    canonicalUrl: `https://www.mixcloud.com/media-dj/${tag}/`,
    title: null,
    description: null,
    uploader: null,
    durationSeconds: null,
    uploadedAt: null,
    thumbnailUrl: null,
  };
  const form: SetFormValues = {
    displayTitle: `Media Set ${tag}`,
    performers: `Media DJ ${tag}`,
    performedOn: "",
    entries: [
      row("Linked Artist", `Linked Tune ${tag}`),
      row("Maybe", `Proposal ${tag}`, { verified: false }),
    ],
  };
  const saved = await saveSet(db, { form, source });
  if (!saved.ok) throw new Error(saved.message);
  setId = saved.setId;
  const published = await publishSet(db, setId);
  if (!published.ok) throw new Error("publish");
  const signed = await signUp(db, {
    displayName: `Linker${tag}`,
    email: `linker-${tag}@example.com`,
    password: "a-long-test-password",
  });
  if (!signed.ok) throw new Error(signed.message);
  userId = signed.userId;
});

describe("media links", () => {
  it("accepts a link to a known service on a verified row only", async () => {
    expect(
      await submitMediaLink(
        db,
        { id: userId },
        { setId, position: 2, url: "https://open.spotify.com/track/x" },
      ),
    ).toMatchObject({ ok: false });
    expect(
      await submitMediaLink(
        db,
        { id: userId },
        { setId, position: 1, url: "https://evil.example/t" },
      ),
    ).toMatchObject({ ok: false, field: "url" });
    expect(
      await submitMediaLink(
        db,
        { id: userId },
        {
          setId,
          position: 1,
          url: "https://open.spotify.com/track/abc?si=track-me",
        },
      ),
    ).toEqual({ ok: true });
    expect(
      await submitMediaLink(
        db,
        { id: userId },
        { setId, position: 1, url: "https://open.spotify.com/track/abc" },
      ),
    ).toMatchObject({ ok: false, message: expect.stringContaining("already") });
  });

  it("shows a link only after it's accepted, and decides once", async () => {
    const pending = (await listPendingMediaLinks(db)).find(
      (l) => l.track.title === `Linked Tune ${tag}`,
    );
    expect(pending).toMatchObject({
      platform: "spotify",
      url: "https://open.spotify.com/track/abc",
    });
    trackSlug = pending?.track.slug ?? "";
    expect(await acceptedLinksBySlug(db, [trackSlug])).toEqual({});

    expect(await decideMediaLink(db, pending?.id ?? "", "accepted")).toMatchObject({ ok: true });
    expect(await decideMediaLink(db, pending?.id ?? "", "rejected")).toMatchObject({ ok: false });
    expect(await acceptedLinksBySlug(db, [trackSlug])).toEqual({
      [trackSlug]: [{ platform: "spotify", url: "https://open.spotify.com/track/abc" }],
    });
  });
});
