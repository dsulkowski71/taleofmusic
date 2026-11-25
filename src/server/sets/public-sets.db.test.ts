import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import type { EditorEntry, EditorSource, SetFormValues } from "@/features/set-editor/schema";
import { djSets } from "@/server/db/schema";
import { mergeEntities } from "@/server/entities/registry";
import {
  changeSetSlug,
  getPublicSetBySlug,
  listIndexableSets,
  listPublishedSets,
} from "@/server/sets/public-sets";
import { publishSet, saveSet, unpublishSet } from "@/server/sets/set-service";
import { createTestDb } from "../../../tests/db/helpers";

// Synthetic test data only.
const { db, pool } = createTestDb();
afterAll(() => pool.end());

let counter = 0;
const source = (): EditorSource => {
  counter += 1;
  const id = `public-dj/show-${process.pid}-${counter}`;
  return {
    platform: "mixcloud",
    externalId: id,
    canonicalUrl: `https://www.mixcloud.com/${id}/`,
    title: "Platform title",
    description: null,
    uploader: null,
    durationSeconds: null,
    uploadedAt: null,
    thumbnailUrl: "https://thumbnailer.mixcloud.com/unsafe/test.jpg",
  };
};

const entry = (i: number): EditorEntry => ({
  timestamp: `${i}:00`,
  artist: `Public Artist ${i}`,
  title: `Public Track ${i}`,
  version: "",
  isId: false,
  verified: false,
  raw: "",
});

const form = (title: string, tracks: number): SetFormValues => ({
  displayTitle: title,
  performers: "Public Test Performer",
  performedOn: "",
  entries: Array.from({ length: tracks }, (_, i) => entry(i + 1)),
});

async function createSet(title: string, tracks: number) {
  const result = await saveSet(db, { source: source(), form: form(title, tracks) });
  if (!result.ok) throw new Error(result.message);
  const [row] = await db
    .select({ slug: djSets.slug })
    .from(djSets)
    .where(eq(djSets.id, result.setId));
  return { id: result.setId, slug: row!.slug };
}

describe("public set pages", () => {
  it("are not found while the set is a draft", async () => {
    const set = await createSet("Public Draft Set", 6);
    expect(await getPublicSetBySlug(db, set.slug)).toEqual({ kind: "not_found" });
  });

  it("show a published set with its performers, sources and tracklist", async () => {
    const set = await createSet("Public Rich Set", 6);
    await publishSet(db, set.id);
    const result = await getPublicSetBySlug(db, set.slug);
    expect(result.kind).toBe("found");
    if (result.kind !== "found") return;
    expect(result.set).toMatchObject({
      displayTitle: "Public Rich Set",
      visibility: "published",
      indexable: true,
      performers: [{ name: "Public Test Performer" }],
    });
    expect(result.set.sources).toHaveLength(1);
    expect(result.set.entries).toHaveLength(6);
    expect(result.set.entries.every((e) => e.identification === "proposed")).toBe(true);
  });

  it("marks thin published sets as not indexable and keeps them out of the sitemap", async () => {
    const set = await createSet("Public Thin Set", 2);
    await publishSet(db, set.id);
    const [row] = await db.select().from(djSets).where(eq(djSets.id, set.id));
    expect(row).toMatchObject({ visibility: "published", indexable: false });
    const sitemap = await listIndexableSets(db);
    expect(sitemap.find((s) => s.slug === set.slug)).toBeUndefined();
  });

  it("updates indexability when a published set is edited", async () => {
    const set = await createSet("Public Growing Set", 2);
    await publishSet(db, set.id);
    await saveSet(db, { setId: set.id, form: form("Public Growing Set", 7) });
    const [row] = await db.select().from(djSets).where(eq(djSets.id, set.id));
    expect(row?.indexable).toBe(true);
    expect((await listIndexableSets(db)).some((s) => s.slug === set.slug)).toBe(true);

    await unpublishSet(db, set.id);
    expect((await listIndexableSets(db)).some((s) => s.slug === set.slug)).toBe(false);
    expect(await getPublicSetBySlug(db, set.slug)).toEqual({ kind: "not_found" });
  });

  it("lists only published sets", async () => {
    const draft = await createSet("Public Listed Draft", 6);
    const published = await createSet("Public Listed Published", 6);
    await publishSet(db, published.id);
    const list = await listPublishedSets(db, 500);
    expect(list.some((s) => s.slug === published.slug)).toBe(true);
    expect(list.some((s) => s.slug === draft.slug)).toBe(false);
    expect(list.find((s) => s.slug === published.slug)).toMatchObject({
      trackCount: 6,
      sources: ["mixcloud"],
      // Ready for the player bar; the embed only loads when the visitor presses Play.
      playable: {
        slug: published.slug,
        sources: [{ platform: "mixcloud", embedUrl: expect.stringContaining("autoplay=1") }],
      },
    });
  });
});

describe("addresses", () => {
  it("redirects an old address after a change and allows taking it back", async () => {
    const set = await createSet("Public Address Set", 6);
    await publishSet(db, set.id);
    const changed = await db.transaction((tx) =>
      changeSetSlug(tx, set.id, "public-address-renamed"),
    );
    expect(changed).toEqual({ ok: true, slug: "public-address-renamed" });
    expect(await getPublicSetBySlug(db, set.slug)).toEqual({
      kind: "redirect",
      slug: "public-address-renamed",
    });

    const back = await db.transaction((tx) => changeSetSlug(tx, set.id, set.slug));
    expect(back).toEqual({ ok: true, slug: set.slug });
    expect(await getPublicSetBySlug(db, "public-address-renamed")).toEqual({
      kind: "redirect",
      slug: set.slug,
    });
    expect((await getPublicSetBySlug(db, set.slug)).kind).toBe("found");
  });

  it("refuses taken, reserved and invalid addresses", async () => {
    const a = await createSet("Public Taken A", 1);
    const b = await createSet("Public Taken B", 1);
    expect(await changeSetSlug(db, b.id, a.slug)).toMatchObject({ ok: false });
    expect(await changeSetSlug(db, b.id, "new")).toMatchObject({ ok: false, message: /reserved/ });
    expect(await changeSetSlug(db, b.id, "Bad Address!")).toMatchObject({ ok: false });
  });

  it("never gives a new set the reserved address 'new'", async () => {
    const set = await createSet("New", 1);
    expect(set.slug).toBe("new-set");
  });

  it("redirects a merged duplicate to the set it was merged into", async () => {
    const target = await createSet("Public Merge Target", 6);
    const duplicate = await createSet("Public Merge Duplicate", 6);
    await publishSet(db, target.id);
    await publishSet(db, duplicate.id);
    await mergeEntities(db, {
      kind: "dj_set",
      sourceId: duplicate.id,
      targetId: target.id,
      reason: "Same performance (test)",
    });
    expect(await getPublicSetBySlug(db, duplicate.slug)).toEqual({
      kind: "redirect",
      slug: target.slug,
    });
  });

  it("returns not found for malformed slugs without querying", async () => {
    expect(await getPublicSetBySlug(db, "../../etc/passwd")).toEqual({ kind: "not_found" });
  });
});
