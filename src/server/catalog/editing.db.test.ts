import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { emptyOccasion, type EditorSource, type SetFormValues } from "@/features/set-editor/schema";
import { listAudit, recordAudit } from "@/server/admin/audit";
import { resolveArtistName } from "@/server/catalog/artists";
import {
  addEntityAlias,
  getEntityDetail,
  listEntities,
  removeEntityAlias,
  updateEntity,
} from "@/server/catalog/editing";
import { resolveFestival, resolveVenue } from "@/server/catalog/occasions";
import { adminAuditLog, artists, djSets, festivalEditions, venues } from "@/server/db/schema";
import { publishSet, saveSet } from "@/server/sets/set-service";
import { createTestDb } from "../../../tests/db/helpers";

const { db, pool } = createTestDb();
afterAll(() => pool.end());
const tag = `${process.pid}`;
const actor = { userId: null, role: "admin" as const, name: "Editor" };

let editionId = "";

beforeAll(async () => {
  const source: EditorSource = {
    platform: "mixcloud",
    externalId: `edit-dj/${tag}`,
    canonicalUrl: `https://www.mixcloud.com/edit-dj/${tag}/`,
    title: null,
    description: null,
    uploader: null,
    durationSeconds: null,
    uploadedAt: null,
    thumbnailUrl: null,
  };
  const form: SetFormValues = {
    displayTitle: `Editing Set ${tag}`,
    performers: `Editing DJ ${tag}`,
    performedOn: "",
    occasion: {
      ...emptyOccasion,
      kind: "festival",
      festival: `Editing Fest ${tag}`,
      editionYear: "2025",
    },
    entries: [],
  };
  const saved = await saveSet(db, { form, source });
  if (!saved.ok) throw new Error(saved.message);
  await publishSet(db, saved.setId);
  const [set] = await db.select().from(djSets).where(eq(djSets.id, saved.setId));
  editionId = set?.festivalEditionId ?? "";
});

describe("updateEntity", () => {
  it("renames an artist, keeps the address and lists the changes", async () => {
    const [artist] = await db
      .select()
      .from(artists)
      .where(eq(artists.name, `Editing DJ ${tag}`));
    if (!artist) throw new Error("artist");
    const result = await updateEntity(db, "artist", artist.id, {
      name: `Édited DJ ${tag}`,
      countryCode: "nl",
    });
    expect(result).toMatchObject({
      ok: true,
      changes: [
        { field: "name", from: `Editing DJ ${tag}`, to: `Édited DJ ${tag}` },
        { field: "countryCode", from: "", to: "NL" },
      ],
    });
    const [after] = await db.select().from(artists).where(eq(artists.id, artist.id));
    expect(after).toMatchObject({
      slug: artist.slug,
      nameNormalized: `edited dj ${tag}`,
      countryCode: "NL",
    });
  });

  it("refuses a name another record has (that's a merge) and invalid values", async () => {
    const a = await resolveArtistName(db, `Twin One ${tag}`);
    await resolveArtistName(db, `Twin Two ${tag}`);
    expect(
      await updateEntity(db, "artist", a.artistId, { name: `Twin Two ${tag}`, countryCode: "" }),
    ).toMatchObject({
      ok: false,
      field: "name",
    });
    expect(
      await updateEntity(db, "artist", a.artistId, { name: "", countryCode: "" }),
    ).toMatchObject({ ok: false });
    expect(
      await updateEntity(db, "artist", a.artistId, { name: "X", countryCode: "NLD" }),
    ).toMatchObject({
      ok: false,
      field: "countryCode",
    });
  });

  it("sets confirmed edition dates and checks their order", async () => {
    expect(
      await updateEntity(db, "edition", editionId, {
        label: "",
        startsOn: "2025-07-20",
        endsOn: "2025-07-18",
      }),
    ).toMatchObject({ ok: false, field: "endsOn" });
    expect(
      await updateEntity(db, "edition", editionId, {
        label: "",
        startsOn: "2025-07-18",
        endsOn: "2025-07-20",
      }),
    ).toMatchObject({ ok: true });
    const [edition] = await db
      .select()
      .from(festivalEditions)
      .where(eq(festivalEditions.id, editionId));
    expect(edition).toMatchObject({ startsOn: "2025-07-18", endsOn: "2025-07-20" });
  });

  it("edits a venue and reports no change when nothing changed", async () => {
    const venue = await resolveVenue(db, {
      name: `Edit Hall ${tag}`,
      city: null,
      countryCode: null,
    });
    expect(
      await updateEntity(db, "venue", venue.id, {
        name: `Edit Hall ${tag}`,
        city: "",
        countryCode: "",
      }),
    ).toMatchObject({
      ok: true,
      changes: [],
    });
    await updateEntity(db, "venue", venue.id, {
      name: `Edit Hall ${tag}`,
      city: "Gdańsk",
      countryCode: "pl",
    });
    const [after] = await db.select().from(venues).where(eq(venues.id, venue.id));
    expect(after).toMatchObject({ city: "Gdańsk", countryCode: "PL" });
  });
});

describe("aliases for every kind", () => {
  it("adds and removes a festival alias, refusing another festival's name", async () => {
    const fest = await resolveFestival(db, `Alias Fest ${tag}`);
    await resolveFestival(db, `Other Fest ${tag}`);
    expect(await addEntityAlias(db, "festival", fest.id, `Other Fest ${tag}`)).toMatchObject({
      ok: false,
    });
    expect(await addEntityAlias(db, "festival", fest.id, `AF ${tag}`)).toEqual({ ok: true });
    const detail = await getEntityDetail(db, "festival", fest.id);
    const alias = detail?.aliases.find((a) => a.name === `AF ${tag}`);
    expect(alias).toBeTruthy();
    expect(await removeEntityAlias(db, fest.id, alias?.id ?? "")).toBe(`AF ${tag}`);
  });
});

describe("listEntities", () => {
  it("searches by name ignoring accents, filters by status and pages", async () => {
    const found = await listEntities(db, "artist", { q: `edited dj ${tag}` });
    expect(found.rows.map((r) => r.name)).toEqual([`Édited DJ ${tag}`]);
    const publicOnly = await listEntities(db, "artist", { q: tag, status: "public" });
    expect(publicOnly.rows.every((r) => r.visibility === "published")).toBe(true);
    // Distinct names, so they don't land in the duplicate-review queue.
    for (let i = 0; i < 52; i += 1) await resolveArtistName(db, `${randomUUID()} pgr${tag}`);
    const first = await listEntities(db, "artist", { q: `pgr${tag}` });
    const second = await listEntities(db, "artist", { q: `pgr${tag}`, page: 2 });
    expect(first).toMatchObject({ hasMore: true });
    expect(first.rows).toHaveLength(50);
    expect(second.rows).toHaveLength(2);
  });
});

describe("audit log", () => {
  it("records decisions and finds them by record and text", async () => {
    await recordAudit(db, actor, {
      action: "artist.update",
      entityKind: "artist",
      entityId: "00000000-0000-4000-8000-00000000a0d1",
      summary: `Audit check ${tag}`,
      before: { name: "A" },
      after: { name: "B" },
    });
    const byEntity = await listAudit(db, { entityId: "00000000-0000-4000-8000-00000000a0d1" });
    expect(byEntity.rows[0]).toMatchObject({
      summary: `Audit check ${tag}`,
      actorName: "Editor",
      before: { name: "A" },
    });
    const byText = await listAudit(db, { q: `audit check ${tag}` });
    expect(byText.rows).toHaveLength(1);
    const all = await db.select().from(adminAuditLog);
    expect(all.length).toBeGreaterThan(0);
  });
});
