import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type {
  EditorEntry,
  EditorSource,
  OccasionValues,
  SetFormValues,
} from "@/features/set-editor/schema";
import { emptyOccasion } from "@/features/set-editor/schema";
import { parseQuery, PAGE_SIZE, type ParsedQuery } from "@/features/search/query";
import { addArtistAlias } from "@/server/catalog/artists";
import { acceptReview } from "@/server/catalog/review";
import { artists, matchCandidates } from "@/server/db/schema";
import { searchGrouped, searchKind, setYearsFor } from "@/server/search/search-service";
import { publishSet, saveSet } from "@/server/sets/set-service";
import { createTestDb } from "../../../tests/db/helpers";

// Synthetic data. A unique made-up word keeps these searches away from other tests' records.
const { db, pool } = createTestDb();
afterAll(() => pool.end());

const word = `zq${process.pid}x`;
let counter = 0;

const source = (): EditorSource => {
  counter += 1;
  const id = `search-dj/${word}-${counter}`;
  return {
    platform: "mixcloud",
    externalId: id,
    canonicalUrl: `https://www.mixcloud.com/${id}/`,
    title: null,
    description: null,
    uploader: null,
    durationSeconds: null,
    uploadedAt: null,
    thumbnailUrl: null,
  };
};

const rows = (verifiedTitle?: string): EditorEntry[] =>
  Array.from({ length: 5 }, (_, i) => ({
    timestamp: "",
    artist: `Search Producer ${word}`,
    title: i === 0 && verifiedTitle ? verifiedTitle : `Plain Tune ${i}`,
    version: "",
    isId: false,
    verified: i === 0 && Boolean(verifiedTitle),
    raw: "",
  }));

async function addSet(input: {
  title: string;
  performer: string;
  performedOn?: string;
  occasion?: Partial<OccasionValues>;
  verifiedTitle?: string;
  publish?: boolean;
}) {
  const form: SetFormValues = {
    displayTitle: input.title,
    performers: input.performer,
    performedOn: input.performedOn ?? "",
    occasion: { ...emptyOccasion, ...input.occasion },
    entries: rows(input.verifiedTitle),
  };
  const saved = await saveSet(db, { form, source: source() });
  if (!saved.ok) throw new Error(saved.message);
  if (input.publish !== false) await publishSet(db, saved.setId);
  return saved.setId;
}

const q = (text: string): ParsedQuery => {
  const parsed = parseQuery(text);
  if (!parsed) throw new Error(`query too short: ${text}`);
  return parsed;
};

beforeAll(async () => {
  await addSet({
    title: `Ámelié ${word} – Harbour Night`,
    performer: `Ámelié ${word}`,
    performedOn: "2024-05-04",
    occasion: {
      kind: "event",
      event: `Harbour Night ${word}`,
      venue: `Dock Hall ${word}`,
      city: "Gdańsk",
    },
    verifiedTitle: `Signal Fire ${word}`,
  });
  await addSet({
    title: `Ámelié ${word} – Summer Festival`,
    performer: `Ámelié ${word}`,
    performedOn: "2025-07-20",
    occasion: { kind: "festival", festival: `Coastline ${word}`, editionYear: "2025" },
  });
  // A draft is never searchable.
  await addSet({ title: `Hidden Draft ${word}`, performer: `Hidden DJ ${word}`, publish: false });
});

describe("searchGrouped", () => {
  it("finds every main kind, ignoring case and diacritics", async () => {
    const result = await searchGrouped(db, q(`amelie ${word}`));
    const kinds = result.groups.map((g) => g.kind);
    expect(kinds).toContain("set");
    expect(kinds).toContain("artist");
    const artist = result.groups.find((g) => g.kind === "artist")?.hits[0];
    expect(artist).toMatchObject({ title: `Ámelié ${word}`, subtitle: "2 DJ sets" });
    expect(artist?.href).toMatch(/^\/artists\/[a-z0-9-]+$/);

    const everything = await searchGrouped(db, q(word));
    expect(everything.groups.map((g) => g.kind).sort()).toEqual(
      ["artist", "event", "festival", "set", "track", "venue"].sort(),
    );
  });

  it("never returns drafts", async () => {
    const result = await searchGrouped(db, q(`hidden ${word}`));
    expect(result.groups).toEqual([]);
  });

  it("labels unverified tracklists and lists every named track", async () => {
    const result = await searchGrouped(db, q(`summer ${word}`));
    const set = result.groups.find((g) => g.kind === "set")?.hits[0];
    expect(set?.set).toMatchObject({
      trackCount: 5,
      verifiedCount: 0,
      eventLabel: `Coastline ${word} 2025`,
    });
    // Unverified rows ("Plain Tune") have their own track page too (owner's rule).
    expect(
      (await searchGrouped(db, q("plain tune"))).groups.map((g) => g.kind),
    ).toContain("track");
    const track = (await searchGrouped(db, q(`signal fire ${word}`))).groups.find(
      (g) => g.kind === "track",
    );
    expect(track?.hits[0]?.title).toBe(`Search Producer ${word} – Signal Fire ${word}`);
  });

  it("matches aliases and links merged duplicates to the canonical record", async () => {
    const [artist] = await db
      .select()
      .from(artists)
      .where(eq(artists.name, `Ámelié ${word}`));
    if (!artist) throw new Error("artist missing");
    await addArtistAlias(db, artist.id, `Formerly ${word}`);
    const byAlias = await searchGrouped(db, q(`formerly ${word}`));
    expect(byAlias.groups.find((g) => g.kind === "artist")?.hits[0]?.href).toBe(
      `/artists/${artist.slug}`,
    );

    // A typo duplicate, merged in review, disappears from search; its name still finds the original.
    await addSet({ title: `Duplicate set ${word}`, performer: `Amelie ${word}s` });
    const [typo] = await db
      .select()
      .from(artists)
      .where(eq(artists.name, `Amelie ${word}s`));
    const [item] = await db
      .select()
      .from(matchCandidates)
      .where(eq(matchCandidates.subjectId, typo?.id ?? ""));
    await db.transaction((tx) => acceptReview(tx, item?.id ?? ""));
    const after = await searchGrouped(db, q(`amelie ${word}s`));
    const hrefs = after.groups.find((g) => g.kind === "artist")?.hits.map((h) => h.href) ?? [];
    expect(hrefs).toEqual([`/artists/${artist.slug}`]);
  });

  it("finds events by venue and venues by city", async () => {
    const event = await searchGrouped(db, q(`dock hall ${word}`));
    expect(event.groups.find((g) => g.kind === "event")?.hits[0]?.title).toBe(
      `Harbour Night ${word}`,
    );
    const venue = (await searchGrouped(db, q(`gdańsk ${word}`))).groups.find(
      (g) => g.kind === "venue",
    );
    expect(venue?.hits[0]).toMatchObject({ title: `Dock Hall ${word}`, subtitle: "Gdańsk" });
  });
});

describe("searchKind", () => {
  it("pages results and caps each page", async () => {
    for (let i = 0; i < PAGE_SIZE + 2; i += 1) {
      await addSet({ title: `Bulk ${word} ${i}`, performer: `Bulk DJ ${word}` });
    }
    const first = await searchKind(db, q(`bulk ${word}`), "set", 1);
    expect(first.hits).toHaveLength(PAGE_SIZE);
    expect(first).toMatchObject({ hasMore: true, total: PAGE_SIZE + 2 });
    const second = await searchKind(db, q(`bulk ${word}`), "set", 2);
    expect(second.hits).toHaveLength(2);
    expect(second.hasMore).toBe(false);
    const all = new Set([...first.hits, ...second.hits].map((h) => h.href));
    expect(all.size).toBe(PAGE_SIZE + 2);
  });

  it("filters and sorts sets", async () => {
    const query = q(`amelie ${word}`);
    const newest = await searchKind(db, query, "set", 1, { sort: "newest", at: "any" });
    expect(newest.hits.map((h) => h.set?.performedOn)).toEqual([
      "2025-07-20",
      "2024-05-04",
      undefined,
    ]);
    const oldest = await searchKind(db, query, "set", 1, { sort: "oldest", at: "any" });
    expect(oldest.hits[0]?.set?.performedOn).toBe("2024-05-04");
    const in2024 = await searchKind(db, query, "set", 1, {
      sort: "relevance",
      year: 2024,
      at: "any",
    });
    expect(in2024.hits.map((h) => h.set?.performedOn)).toEqual(["2024-05-04"]);
    const atFestival = await searchKind(db, query, "set", 1, { sort: "relevance", at: "festival" });
    expect(atFestival.hits.map((h) => h.title)).toEqual([`Ámelié ${word} – Summer Festival`]);
    expect(await setYearsFor(db, query)).toEqual([2025, 2024]);
  });
});
