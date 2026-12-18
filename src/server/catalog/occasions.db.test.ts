import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import type {
  EditorEntry,
  EditorSource,
  OccasionValues,
  SetFormValues,
} from "@/features/set-editor/schema";
import { emptyOccasion } from "@/features/set-editor/schema";
import {
  getPublicEdition,
  getPublicEventBySlug,
  getPublicFestivalBySlug,
} from "@/server/catalog/occasion-pages";
import { resolveEvent, resolveVenue } from "@/server/catalog/occasions";
import { acceptReview, rejectReview } from "@/server/catalog/review";
import {
  djSets,
  entities,
  events,
  festivalEditions,
  festivals,
  matchCandidates,
  stages,
  venues,
} from "@/server/db/schema";
import { getSetForEditor, publishSet, saveSet, unpublishSet } from "@/server/sets/set-service";
import { createTestDb } from "../../../tests/db/helpers";

// Synthetic names only; every name carries the process id so runs never collide.
const { db, pool } = createTestDb();
afterAll(() => pool.end());

const tag = `${process.pid}`;
let counter = 0;
const next = () => {
  counter += 1;
  return counter;
};

const source = (): EditorSource => {
  const id = `occasion-dj/show-${tag}-${next()}`;
  return {
    platform: "mixcloud",
    externalId: id,
    canonicalUrl: `https://www.mixcloud.com/${id}/`,
    title: "Platform title",
    description: null,
    uploader: null,
    durationSeconds: null,
    uploadedAt: null,
    thumbnailUrl: null,
  };
};

// Five named rows so the set itself is rich enough to be indexed.
const entries: EditorEntry[] = Array.from({ length: 5 }, (_, i) => ({
  timestamp: "",
  artist: `Occasion Artist ${i}`,
  title: `Occasion Tune ${i}`,
  version: "",
  isId: false,
  verified: false,
  raw: "",
}));

async function publishedSet(occasion: Partial<OccasionValues>, performedOn = "") {
  const form: SetFormValues = {
    displayTitle: `Occasion Set ${tag} ${next()}`,
    performers: `Occasion DJ ${tag} ${next()}`,
    performedOn,
    occasion: { ...emptyOccasion, ...occasion },
    entries,
  };
  const saved = await saveSet(db, { form, source: source() });
  if (!saved.ok) throw new Error(saved.message);
  const published = await publishSet(db, saved.setId);
  if (!published.ok) throw new Error(published.message);
  return saved;
}

async function setRow(id: string) {
  const [row] = await db.select().from(djSets).where(eq(djSets.id, id));
  if (!row) throw new Error("set missing");
  return row;
}

describe("festival editions", () => {
  const festival = `Harbour Lights Festival ${tag}`;

  it("are created from a set and reused for the same year", async () => {
    const first = await publishedSet({
      kind: "festival",
      festival,
      editionYear: "2025",
      stage: "Main Stage",
      venue: `Harbour Park ${tag}`,
      city: "Rotterdam",
      country: "nl",
    });
    const second = await publishedSet({
      kind: "festival",
      festival,
      editionYear: "2025",
      stage: "main stage",
    });
    const a = await setRow(first.setId);
    const b = await setRow(second.setId);
    expect(a.festivalEditionId).toBeTruthy();
    expect(b.festivalEditionId).toBe(a.festivalEditionId);
    // Same stage name (any case) → the same stage.
    expect(b.stageId).toBe(a.stageId);

    const [edition] = await db
      .select()
      .from(festivalEditions)
      .where(eq(festivalEditions.id, a.festivalEditionId ?? ""));
    expect(edition).toMatchObject({ year: 2025, slug: "2025", startsOn: null, endsOn: null });
    // Two published sets → the edition page is indexable; the venue came from the editor.
    expect(edition).toMatchObject({ visibility: "published", indexable: true });
    expect(edition?.venueId).toBe(a.venueId);
    const [venue] = await db
      .select()
      .from(venues)
      .where(eq(venues.id, a.venueId ?? ""));
    expect(venue).toMatchObject({ city: "Rotterdam", countryCode: "NL" });
  });

  it("keep another year and a labelled weekend separate", async () => {
    const other = await publishedSet({ kind: "festival", festival, editionYear: "2024" });
    const weekend = await publishedSet({
      kind: "festival",
      festival,
      editionYear: "2025",
      editionLabel: "Weekend 2",
    });
    const rows = await db
      .select({ slug: festivalEditions.slug })
      .from(festivalEditions)
      .where(eq(festivalEditions.id, (await setRow(weekend.setId)).festivalEditionId ?? ""));
    expect(rows[0]?.slug).toBe("2025-weekend-2");
    expect((await setRow(other.setId)).festivalEditionId).not.toBe(
      (await setRow(weekend.setId)).festivalEditionId,
    );
  });

  it("show on public pages; one-set editions are public but not indexed", async () => {
    const [row] = await db.select().from(festivals).where(eq(festivals.name, festival));
    const page = await getPublicFestivalBySlug(db, row?.slug ?? "");
    expect(page.kind).toBe("found");
    if (page.kind !== "found") return;
    expect(page.page.editions.map((e) => e.slug).sort()).toEqual([
      "2024",
      "2025",
      "2025-weekend-2",
    ]);
    expect(page.page.indexable).toBe(true);

    const single = await getPublicEdition(db, row?.slug ?? "", "2024");
    expect(single.kind).toBe("found");
    if (single.kind === "found") expect(single.page.indexable).toBe(false);
  });

  it("disappear when their only set is taken down", async () => {
    const lonely = `Lonely Fest ${tag}`;
    const saved = await publishedSet({ kind: "festival", festival: lonely, editionYear: "2023" });
    const [before] = await db.select().from(festivals).where(eq(festivals.name, lonely));
    expect(before?.visibility).toBe("published");
    await unpublishSet(db, saved.setId);
    const [after] = await db.select().from(festivals).where(eq(festivals.name, lonely));
    expect(after?.visibility).toBe("draft");
    expect((await getPublicFestivalBySlug(db, after?.slug ?? "")).kind).toBe("not_found");
  });

  it("a similar festival name goes to review, never merged automatically", async () => {
    await publishedSet({
      kind: "festival",
      festival: `Harbour Light Festival ${tag}`,
      editionYear: "2025",
    });
    const [typo] = await db
      .select()
      .from(festivals)
      .where(eq(festivals.name, `Harbour Light Festival ${tag}`));
    const [existing] = await db.select().from(festivals).where(eq(festivals.name, festival));
    if (!typo || !existing) throw new Error("festivals missing");
    expect(typo.id).not.toBe(existing.id);
    const [item] = await db
      .select()
      .from(matchCandidates)
      .where(
        and(eq(matchCandidates.subjectId, typo.id), eq(matchCandidates.candidateId, existing.id)),
      );
    expect(item?.status).toBe("pending");

    // Merging moves the duplicate 2025 edition's sets into the existing 2025 edition.
    await db.transaction((tx) => acceptReview(tx, item?.id ?? ""));
    expect(await getPublicFestivalBySlug(db, typo.slug)).toEqual({
      kind: "redirect",
      path: `/festivals/${existing.slug}`,
    });
    const edition = await getPublicEdition(db, existing.slug, "2025");
    expect(edition.kind).toBe("found");
    if (edition.kind === "found") expect(edition.page.sets).toHaveLength(3);
    const [entity] = await db.select().from(entities).where(eq(entities.id, typo.id));
    expect(entity?.mergedIntoId).toBe(existing.id);
  });
});

describe("events", () => {
  it("are identified by name and date", async () => {
    const name = `Night Shift ${tag}`;
    const a = await publishedSet({ kind: "event", event: name, stage: "Room 2" }, "2025-03-08");
    const b = await publishedSet({ kind: "event", event: name }, "2025-03-08");
    const c = await publishedSet({ kind: "event", event: name }, "2025-04-12");
    const [rowA, rowB, rowC] = [
      await setRow(a.setId),
      await setRow(b.setId),
      await setRow(c.setId),
    ];
    expect(rowB.eventId).toBe(rowA.eventId);
    // Another date is another night, not a duplicate.
    expect(rowC.eventId).not.toBe(rowA.eventId);
    const [event] = await db
      .select()
      .from(events)
      .where(eq(events.id, rowA.eventId ?? ""));
    expect(event).toMatchObject({
      startsOn: "2025-03-08",
      visibility: "published",
      indexable: true,
    });
    const [stage] = await db
      .select()
      .from(stages)
      .where(eq(stages.id, rowA.stageId ?? ""));
    expect(stage).toMatchObject({ name: "Room 2", eventId: rowA.eventId });

    const page = await getPublicEventBySlug(db, event?.slug ?? "");
    expect(page.kind).toBe("found");
    if (page.kind === "found") expect(page.page.sets).toHaveLength(2);
  });

  it("send a same-name event without a date to review", async () => {
    const name = `Undated Party ${tag}`;
    const dated = await resolveEvent(db, name, "2025-06-01");
    const undated = await resolveEvent(db, name, null);
    expect(undated).toMatchObject({ created: true, needsReview: true });
    expect(undated.id).not.toBe(dated.id);
    const [item] = await db
      .select()
      .from(matchCandidates)
      .where(eq(matchCandidates.subjectId, undated.id));
    await rejectReview(db, item?.id ?? "");
    const [entity] = await db.select().from(entities).where(eq(entities.id, undated.id));
    expect(entity?.mergedIntoId).toBeNull();
  });
});

describe("venues", () => {
  it("are matched within a city and never get invented details", async () => {
    const name = `Warehouse ${tag}`;
    const a = await resolveVenue(db, { name, city: null, countryCode: null });
    const b = await resolveVenue(db, { name, city: "Berlin", countryCode: "DE" });
    expect(b).toMatchObject({ id: a.id, created: false });
    const [filled] = await db.select().from(venues).where(eq(venues.id, a.id));
    expect(filled).toMatchObject({ city: "Berlin", countryCode: "DE" });
    // Same name in another known city is another place.
    const c = await resolveVenue(db, { name, city: "London", countryCode: "GB" });
    expect(c.id).not.toBe(a.id);
  });

  it("are cleared from a set when the editor removes them", async () => {
    const saved = await publishedSet({ venue: `Temporary Club ${tag}` });
    expect((await setRow(saved.setId)).venueId).toBeTruthy();
    const editor = await getSetForEditor(db, saved.setId);
    if (!editor) throw new Error("set missing");
    expect(editor.form.occasion?.venue).toBe(`Temporary Club ${tag}`);
    await saveSet(db, {
      setId: saved.setId,
      form: { ...editor.form, occasion: { ...emptyOccasion } },
    });
    expect((await setRow(saved.setId)).venueId).toBeNull();
  });
});
