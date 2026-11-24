import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { normalizeName } from "@/lib/text/normalize";
import {
  aliases,
  artists,
  djSets,
  entities,
  entityMerges,
  festivalEditions,
  festivals,
  matchCandidates,
  setSources,
  stages,
  tracklistEntries,
  tracks,
} from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import {
  addAlias,
  createEntity,
  mergeEntities,
  queueMatchCandidates,
} from "@/server/entities/registry";
import { resolveEntity } from "@/server/entities/resolution";
import { createTestDb, expectConstraintError, testSlug } from "../../../tests/db/helpers";

// All names below are synthetic test data.
const { db, pool } = createTestDb();
afterAll(() => pool.end());

async function createArtist(executor: DbExecutor, name: string) {
  const id = await createEntity(executor, "artist");
  await executor
    .insert(artists)
    .values({ id, name, nameNormalized: normalizeName(name), slug: testSlug("artist") });
  return id;
}

async function createTrack(executor: DbExecutor, title: string) {
  const id = await createEntity(executor, "track");
  await executor
    .insert(tracks)
    .values({ id, title, titleNormalized: normalizeName(title), slug: testSlug("track") });
  return id;
}

async function createSet(executor: DbExecutor, title = "Test Performer – Test Night") {
  const id = await createEntity(executor, "dj_set");
  await executor.insert(djSets).values({
    id,
    slug: testSlug("set"),
    displayTitle: title,
    displayTitleNormalized: normalizeName(title),
  });
  return id;
}

describe("entity registry", () => {
  it("creates a domain record on top of a registry entity", async () => {
    const id = await createArtist(db, "Test Performer");
    const [entity] = await db.select().from(entities).where(eq(entities.id, id));
    expect(entity).toMatchObject({ kind: "artist", mergedIntoId: null });
  });

  it("rejects a domain record backed by an entity of another kind", async () => {
    const trackEntityId = await createEntity(db, "track");
    await expectConstraintError(
      db.insert(artists).values({
        id: trackEntityId,
        name: "Wrong Kind",
        nameNormalized: "wrong kind",
        slug: testSlug("artist"),
      }),
      "artists_entity_fk",
    );
  });

  it("deletes the domain record together with its entity", async () => {
    const id = await createArtist(db, "Short Lived");
    await db.delete(entities).where(eq(entities.id, id));
    expect(await db.select().from(artists).where(eq(artists.id, id))).toHaveLength(0);
  });

  it("stores aliases once per normalised name", async () => {
    const id = await createArtist(db, "Alias Holder");
    await addAlias(db, { entityId: id, name: "Alias-Holder Live" });
    await addAlias(db, { entityId: id, name: "alias holder LIVE" });
    expect(await db.select().from(aliases).where(eq(aliases.entityId, id))).toHaveLength(1);
  });
});

describe("visibility and indexability", () => {
  it("does not allow indexing an unpublished record", async () => {
    const id = await createArtist(db, "Draft Performer");
    await expectConstraintError(
      db.update(artists).set({ indexable: true }).where(eq(artists.id, id)),
      "artists_indexable_requires_published",
    );
  });

  it("allows a published record that is still not indexed (thin page)", async () => {
    const id = await createArtist(db, "Thin Page Performer");
    await db.update(artists).set({ visibility: "published" }).where(eq(artists.id, id));
    const [row] = await db.select().from(artists).where(eq(artists.id, id));
    expect(row).toMatchObject({ visibility: "published", indexable: false });
  });

  it("requires published_at for published sets", async () => {
    const id = await createSet(db);
    await expectConstraintError(
      db.update(djSets).set({ visibility: "published" }).where(eq(djSets.id, id)),
      "dj_sets_published_at_when_published",
    );
  });

  it("rejects malformed slugs", async () => {
    const id = await createEntity(db, "artist");
    await expectConstraintError(
      db
        .insert(artists)
        .values({ id, name: "Bad Slug", nameNormalized: "bad slug", slug: "Bad Slug" }),
      "artists_slug_format",
    );
  });
});

describe("DJ sets and sources", () => {
  it("lets one performance have sources on several platforms", async () => {
    const setId = await createSet(db);
    await db.insert(setSources).values([
      {
        djSetId: setId,
        platform: "youtube",
        externalId: testSlug("yt"),
        url: "https://youtu.be/x",
      },
      {
        djSetId: setId,
        platform: "soundcloud",
        externalId: testSlug("sc"),
        url: "https://soundcloud.com/a/b",
      },
    ]);
    expect(await db.select().from(setSources).where(eq(setSources.djSetId, setId))).toHaveLength(2);
  });

  it("blocks attaching the same upload to two different sets", async () => {
    const externalId = testSlug("upload");
    const first = await createSet(db);
    const second = await createSet(db);
    await db
      .insert(setSources)
      .values({
        djSetId: first,
        platform: "mixcloud",
        externalId,
        url: "https://www.mixcloud.com/a/b/",
      });
    await expectConstraintError(
      db
        .insert(setSources)
        .values({
          djSetId: second,
          platform: "mixcloud",
          externalId,
          url: "https://www.mixcloud.com/a/b/",
        }),
      "set_sources_platform_external_unique",
    );
  });

  it("keeps different performances with the same title as separate sets", async () => {
    const a = await createSet(db, "Same Title Performer – Same Title Club");
    const b = await createSet(db, "Same Title Performer – Same Title Club");
    expect(a).not.toBe(b);
  });

  it("only accepts https source URLs", async () => {
    const setId = await createSet(db);
    await expectConstraintError(
      db.insert(setSources).values({
        djSetId: setId,
        platform: "youtube",
        externalId: testSlug("yt"),
        url: "http://youtu.be/x",
      }),
      "set_sources_url_https",
    );
  });
});

describe("tracklist entries", () => {
  it("requires a track for identified entries", async () => {
    const setId = await createSet(db);
    await expectConstraintError(
      db
        .insert(tracklistEntries)
        .values({ djSetId: setId, position: 1, identification: "identified" }),
      "tracklist_entries_identified_has_track",
    );
  });

  it("allows official confirmation only for identified entries", async () => {
    const setId = await createSet(db);
    await expectConstraintError(
      db.insert(tracklistEntries).values({
        djSetId: setId,
        position: 1,
        identification: "proposed",
        rawTitle: "Proposed Title",
        officiallyConfirmed: true,
      }),
      "tracklist_entries_confirmed_requires_identified",
    );
  });

  it("keeps positions unique within a set and stores IDs as unidentified", async () => {
    const setId = await createSet(db);
    const trackId = await createTrack(db, "Test Track");
    await db.insert(tracklistEntries).values([
      { djSetId: setId, position: 1, trackId, identification: "identified", startSeconds: 0 },
      { djSetId: setId, position: 2, startSeconds: 245 },
    ]);
    const [second] = await db
      .select()
      .from(tracklistEntries)
      .where(and(eq(tracklistEntries.djSetId, setId), eq(tracklistEntries.position, 2)));
    expect(second?.identification).toBe("unidentified");
    await expectConstraintError(
      db.insert(tracklistEntries).values({ djSetId: setId, position: 2 }),
      "tracklist_entries_set_position_unique",
    );
  });
});

describe("festivals, editions and stages", () => {
  it("validates edition dates and stage parents", async () => {
    const festivalId = await createEntity(db, "festival");
    await db
      .insert(festivals)
      .values({
        id: festivalId,
        name: "Test Fest",
        nameNormalized: "test fest",
        slug: testSlug("fest"),
      });
    const editionId = await createEntity(db, "festival_edition");
    await expectConstraintError(
      db.insert(festivalEditions).values({
        id: editionId,
        festivalId,
        year: 2030,
        slug: "2030",
        startsOn: "2030-07-20",
        endsOn: "2030-07-18",
      }),
      "festival_editions_dates_order",
    );
    await expectConstraintError(
      db.insert(stages).values({ name: "Orphan Stage", nameNormalized: "orphan stage" }),
      "stages_exactly_one_parent",
    );
  });
});

describe("entity resolution and merging", () => {
  it("queues similar names for review without merging anything", async () => {
    const existing = await createArtist(db, "Review Candidate One");
    const incoming = await createArtist(db, "Review Candidat One");

    const result = resolveEntity("Review Candidat One", [
      { id: existing, name: "Review Candidate One" },
    ]);
    expect(result.decision).toBe("review");
    if (result.decision !== "review") return;

    await queueMatchCandidates(db, {
      kind: "artist",
      subjectId: incoming,
      suggestions: result.suggestions,
    });

    const [candidate] = await db
      .select()
      .from(matchCandidates)
      .where(eq(matchCandidates.subjectId, incoming));
    expect(candidate).toMatchObject({ candidateId: existing, status: "pending", reviewedAt: null });

    const both = await db.select().from(entities).where(eq(entities.kind, "artist"));
    expect(both.find((e) => e.id === incoming)?.mergedIntoId).toBeNull();
  });

  it("rejects review pairs of different kinds or the same record", async () => {
    const artistId = await createArtist(db, "Kind Check");
    const trackId = await createTrack(db, "Kind Check");
    await expectConstraintError(
      db.insert(matchCandidates).values({
        kind: "artist",
        subjectId: artistId,
        candidateId: trackId,
        score: "0.900",
      }),
      "match_candidates_candidate_fk",
    );
    await expectConstraintError(
      db.insert(matchCandidates).values({
        kind: "artist",
        subjectId: artistId,
        candidateId: artistId,
        score: "1.000",
      }),
      "match_candidates_distinct",
    );
  });

  it("merges only by explicit decision and logs it", async () => {
    const target = await createArtist(db, "Merge Target");
    const source = await createArtist(db, "Merge Target Duplicate");

    await db.transaction((tx) =>
      mergeEntities(tx, {
        kind: "artist",
        sourceId: source,
        targetId: target,
        reason: "Same person (test)",
      }),
    );

    const [merged] = await db.select().from(entities).where(eq(entities.id, source));
    expect(merged?.mergedIntoId).toBe(target);
    const log = await db.select().from(entityMerges).where(eq(entityMerges.sourceId, source));
    expect(log).toHaveLength(1);

    // The duplicate's own row is kept for history and redirects.
    expect(await db.select().from(artists).where(eq(artists.id, source))).toHaveLength(1);
  });

  it("refuses self-merges, merging twice and merging into a merged record", async () => {
    const a = await createArtist(db, "Chain A");
    const b = await createArtist(db, "Chain B");
    const c = await createArtist(db, "Chain C");

    await expect(
      mergeEntities(db, { kind: "artist", sourceId: a, targetId: a, reason: "x" }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(
      mergeEntities(db, { kind: "artist", sourceId: a, targetId: b, reason: "  " }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    await mergeEntities(db, { kind: "artist", sourceId: b, targetId: c, reason: "test" });
    await expect(
      mergeEntities(db, { kind: "artist", sourceId: a, targetId: b, reason: "test" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      mergeEntities(db, { kind: "artist", sourceId: b, targetId: a, reason: "test" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
