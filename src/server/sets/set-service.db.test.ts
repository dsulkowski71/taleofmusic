import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import type { EditorSource, SetFormValues } from "@/features/set-editor/schema";
import {
  artists,
  djSetArtists,
  djSets,
  matchCandidates,
  setSources,
  tracklistEntries,
} from "@/server/db/schema";
import {
  getSetForEditor,
  listSets,
  publishSet,
  saveSet,
  smartCase,
  unpublishSet,
} from "@/server/sets/set-service";
import { artistGenres, genreCounts, setGenresOf } from "@/server/genres/genres";
import { listPublishedSets } from "@/server/sets/public-sets";
import { createTestDb } from "../../../tests/db/helpers";

// Synthetic test data only.
const { db, pool } = createTestDb();
afterAll(() => pool.end());

let counter = 0;
function source(): EditorSource {
  counter += 1;
  return {
    platform: "mixcloud",
    externalId: `test-dj/test-show-${process.pid}-${counter}`,
    canonicalUrl: `https://www.mixcloud.com/test-dj/test-show-${process.pid}-${counter}/`,
    title: "Original platform title",
    description: "Original description",
    uploader: "Test DJ",
    durationSeconds: 3600,
    uploadedAt: "2025-01-01T20:00:00Z",
    thumbnailUrl: null,
  };
}

const form = (overrides: Partial<SetFormValues> = {}): SetFormValues => ({
  displayTitle: "Service Test Performer – Service Test Club",
  performers: "Service Test Performer",
  performedOn: "",
  entries: [
    {
      timestamp: "0:00",
      artist: "Track Artist",
      title: "Track One",
      version: "Extended Mix",
      isId: false,
      verified: false,
      raw: "",
    },
    { timestamp: "4:35", artist: "", title: "", version: "", isId: true, verified: false, raw: "" },
  ],
  ...overrides,
});

describe("spelling of tracklist rows", () => {
  it("capitalises text typed in lower case and keeps typed capitals", () => {
    expect(smartCase("radical redemption")).toBe("Radical Redemption");
    expect(smartCase("db & stf & radical redemption")).toBe("DB & STF & Radical Redemption");
    expect(smartCase("movin on")).toBe("Movin On");
    expect(smartCase("adriatique ft. sissa")).toBe("Adriatique ft. Sissa");
    expect(smartCase("deadmau5 x Kaskade")).toBe("deadmau5 x Kaskade");
  });
});

describe("genres", () => {
  it("saves a set's genres; genre pages, artists and tracks take them from published sets", async () => {
    const performer = `Genre DJ ${process.pid}-${Date.now()}`;
    const created = await saveSet(db, {
      source: source(),
      form: form({ performers: performer, genres: ["trance", "uplifting-trance"] }),
    });
    if (!created.ok) throw new Error("save failed");
    expect(await setGenresOf(db, created.setId)).toEqual(["trance", "uplifting-trance"]);
    const editor = await getSetForEditor(db, created.setId);
    expect(editor?.form.genres).toEqual(["trance", "uplifting-trance"]);
    // Drafts count nowhere.
    const before = (await genreCounts(db)).find((g) => g.slug === "uplifting-trance")?.sets ?? 0;
    await publishSet(db, created.setId);
    const after = (await genreCounts(db)).find((g) => g.slug === "uplifting-trance")?.sets ?? 0;
    expect(after).toBe(before + 1);
    const inGenre = await listPublishedSets(db, 500, 0, { genre: "uplifting-trance" });
    const [saved] = await db.select().from(djSets).where(eq(djSets.id, created.setId));
    expect(inGenre.map((s) => s.slug)).toContain(saved!.slug);
    expect(inGenre.find((s) => s.slug === saved!.slug)?.genres).toEqual(
      expect.arrayContaining(["trance", "uplifting-trance"]),
    );
    const [artist] = await db.select().from(artists).where(eq(artists.name, performer));
    expect(await artistGenres(db, artist!.id)).toEqual(
      expect.arrayContaining(["trance", "uplifting-trance"]),
    );
    // Saving without genres (older callers) keeps them; an empty list clears them.
    await saveSet(db, { setId: created.setId, form: form({ performers: performer }) });
    expect(await setGenresOf(db, created.setId)).toHaveLength(2);
    await saveSet(db, { setId: created.setId, form: form({ performers: performer, genres: [] }) });
    expect(await setGenresOf(db, created.setId)).toEqual([]);
  });
});

describe("saveSet (new)", () => {
  it("creates a draft with its source and a tracklist of proposals", async () => {
    const result = await saveSet(db, { source: source(), form: form() });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const [set] = await db.select().from(djSets).where(eq(djSets.id, result.setId));
    expect(set).toMatchObject({
      visibility: "draft",
      indexable: false,
      tracklistStatus: "partial",
    });
    // The public name is what the editor typed — the platform title is kept only in set_sources.
    expect(set?.displayTitle).toBe("Service Test Performer – Service Test Club");
    const [stored] = await db.select().from(setSources).where(eq(setSources.djSetId, result.setId));
    expect(stored?.originalTitle).toBe("Original platform title");

    const entries = await db
      .select()
      .from(tracklistEntries)
      .where(eq(tracklistEntries.djSetId, result.setId));
    expect(
      entries.map((e) => [e.position, e.startSeconds, e.identification, e.officiallyConfirmed]),
    ).toEqual([
      [1, 0, "proposed", false],
      [2, 275, "unidentified", false],
    ]);
  });

  it("blocks importing the same upload twice and points to the existing set", async () => {
    const shared = source();
    const first = await saveSet(db, { source: shared, form: form() });
    const second = await saveSet(db, { source: shared, form: form() });
    expect(second).toMatchObject({ ok: false, existingSetId: first.ok ? first.setId : undefined });
  });

  it("gives sets with the same name different addresses", async () => {
    const a = await saveSet(db, {
      source: source(),
      form: form({ displayTitle: "Same Name Set" }),
    });
    const b = await saveSet(db, {
      source: source(),
      form: form({ displayTitle: "Same Name Set" }),
    });
    if (!a.ok || !b.ok) throw new Error("save failed");
    const [setA] = await db.select().from(djSets).where(eq(djSets.id, a.setId));
    const [setB] = await db.select().from(djSets).where(eq(djSets.id, b.setId));
    expect(setA?.slug).toBe("same-name-set");
    expect(setB?.slug).toBe("same-name-set-2");
  });
});

describe("performers", () => {
  it("links an exact name to the existing artist instead of creating a duplicate", async () => {
    await saveSet(db, { source: source(), form: form({ performers: "Exact Match Artist" }) });
    const second = await saveSet(db, {
      source: source(),
      form: form({ performers: "exact-match ARTIST" }),
    });
    if (!second.ok) throw new Error("save failed");
    expect(second.createdArtists).toBe(0);
    const rows = await db
      .select()
      .from(artists)
      .where(eq(artists.nameNormalized, "exact match artist"));
    expect(rows).toHaveLength(1);
  });

  it("creates a new artist for a similar name and queues it for review — no merge", async () => {
    await saveSet(db, { source: source(), form: form({ performers: "Similar Name Collective" }) });
    const result = await saveSet(db, {
      source: source(),
      form: form({ performers: "Similar Name Colective" }),
    });
    if (!result.ok) throw new Error("save failed");
    expect(result).toMatchObject({ createdArtists: 1, artistsToReview: 1 });
    const [created] = await db
      .select()
      .from(artists)
      .where(eq(artists.nameNormalized, "similar name colective"));
    const queue = await db
      .select()
      .from(matchCandidates)
      .where(eq(matchCandidates.subjectId, created!.id));
    expect(queue).toHaveLength(1);
    expect(queue[0]?.status).toBe("pending");
  });

  it("stores b2b performers in order", async () => {
    const result = await saveSet(db, {
      source: source(),
      form: form({ performers: "B2B First, B2B Second" }),
    });
    if (!result.ok) throw new Error("save failed");
    const rows = await db.select().from(djSetArtists).where(eq(djSetArtists.djSetId, result.setId));
    expect(rows.sort((a, b) => a.position - b.position).map((r) => r.role)).toEqual([
      "performer",
      "b2b",
    ]);
  });
});

describe("editing and publishing", () => {
  it("updates details and replaces the tracklist", async () => {
    const created = await saveSet(db, { source: source(), form: form() });
    if (!created.ok) throw new Error("save failed");
    const updated = await saveSet(db, {
      setId: created.setId,
      form: form({
        displayTitle: "Edited Title",
        performedOn: "2025-07-19",
        entries: [
          {
            timestamp: "",
            artist: "Only",
            title: "Row",
            version: "",
            isId: false,
            verified: false,
            raw: "",
          },
        ],
      }),
    });
    expect(updated.ok).toBe(true);
    const loaded = await getSetForEditor(db, created.setId);
    expect(loaded?.form).toMatchObject({ displayTitle: "Edited Title", performedOn: "2025-07-19" });
    expect(loaded?.form.entries).toHaveLength(1);
  });

  it("publishes without confirming proposals or allowing indexing, and can go back to draft", async () => {
    const created = await saveSet(db, { source: source(), form: form() });
    if (!created.ok) throw new Error("save failed");
    expect(await publishSet(db, created.setId)).toEqual({ ok: true });

    const [set] = await db.select().from(djSets).where(eq(djSets.id, created.setId));
    expect(set).toMatchObject({ visibility: "published", indexable: false });
    expect(set?.publishedAt).toBeInstanceOf(Date);
    const entries = await db
      .select()
      .from(tracklistEntries)
      .where(eq(tracklistEntries.djSetId, created.setId));
    expect(entries.every((e) => e.identification !== "identified" && !e.officiallyConfirmed)).toBe(
      true,
    );

    await unpublishSet(db, created.setId);
    const [draft] = await db.select().from(djSets).where(eq(djSets.id, created.setId));
    expect(draft?.visibility).toBe("draft");
  });

  it("lists sets with their track counts", async () => {
    const created = await saveSet(db, {
      source: source(),
      form: form({ displayTitle: "Listed Set" }),
    });
    if (!created.ok) throw new Error("save failed");
    const list = await listSets(db, { q: "Listed Set" });
    expect(list.find((s) => s.id === created.setId)).toMatchObject({
      displayTitle: "Listed Set",
      entryCount: 2,
    });
  });
});
