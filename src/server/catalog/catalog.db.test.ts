import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import type { EditorEntry, EditorSource, SetFormValues } from "@/features/set-editor/schema";
import { addArtistAlias, getPublicArtistBySlug, resolveArtistName } from "@/server/catalog/artists";
import { acceptReview, listPendingReviews, rejectReview } from "@/server/catalog/review";
import { getPublicTrackBySlug, resolveTrack } from "@/server/catalog/tracks";
import {
  artists,
  djSets,
  entities,
  matchCandidates,
  tracklistEntries,
  tracks,
} from "@/server/db/schema";
import { getPublicSetBySlug } from "@/server/sets/public-sets";
import { publishSet, saveSet, unpublishSet } from "@/server/sets/set-service";
import { createTestDb } from "../../../tests/db/helpers";

// Synthetic test data only: every name carries the process id so runs never collide.
const { db, pool } = createTestDb();
afterAll(() => pool.end());

const tag = `${process.pid}`;
let counter = 0;
const uniq = (label: string) => {
  counter += 1;
  return `${label} ${tag}${counter}`;
};

const source = (): EditorSource => {
  counter += 1;
  const id = `catalog-dj/show-${tag}-${counter}`;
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

const row = (artist: string, title: string, verified: boolean, version = ""): EditorEntry => ({
  timestamp: "",
  artist,
  title,
  version,
  isId: false,
  verified,
  raw: "",
});

async function createPublishedSet(performer: string, entries: EditorEntry[]) {
  const form: SetFormValues = {
    displayTitle: uniq("Catalog Set"),
    performers: performer,
    performedOn: "",
    entries,
  };
  const result = await saveSet(db, { form, source: source() });
  if (!result.ok) throw new Error(result.message);
  const published = await publishSet(db, result.setId);
  if (!published.ok) throw new Error(published.message);
  return { setId: result.setId, form, result };
}

async function artistByName(name: string) {
  const [artist] = await db.select().from(artists).where(eq(artists.name, name));
  return artist;
}

describe("verified tracklist rows", () => {
  it("every named row becomes a track; unverified rows stay proposals", async () => {
    const dj = uniq("Verified DJ");
    const producer = uniq("Producer");
    const title = uniq("Anthem");
    const { setId, result } = await createPublishedSet(dj, [
      row(producer, title, true),
      row(uniq("Someone"), uniq("Guess"), false),
    ]);
    // Owner's rule: every named track gets its own page.
    expect(result).toMatchObject({ createdTracks: 2 });

    const entries = await db
      .select()
      .from(tracklistEntries)
      .where(eq(tracklistEntries.djSetId, setId))
      .orderBy(tracklistEntries.position);
    expect(entries[0]).toMatchObject({ identification: "identified" });
    expect(entries[0]?.trackId).toBeTruthy();
    expect(entries[1]).toMatchObject({ identification: "proposed" });
    expect(entries[1]?.trackId).toBeTruthy();

    const [track] = await db.select().from(tracks).where(eq(tracks.title, title));
    expect(track?.visibility).toBe("published");
    // One published set shows the page; search engines get it from the second set on.
    expect(track?.indexable).toBe(false);
    expect((await artistByName(producer))?.visibility).toBe("published");
  });

  it("give a remix its original, whose page lists every version played", async () => {
    const dj = uniq("Family DJ");
    const producer = uniq("Family Producer");
    const title = uniq("Drowning");
    await createPublishedSet(dj, [
      row(`${producer} ft. ${uniq("Singer")}`, title, false, "Avicii Remix"),
      row(producer, title, false, "Tiesto Remix"),
    ]);
    const originals = await db.select().from(tracks).where(eq(tracks.title, title));
    const original = originals.find((t) => !t.version);
    expect(original?.visibility).toBe("published");
    const page = await getPublicTrackBySlug(db, original!.slug);
    if (page.kind !== "found") throw new Error("original page missing");
    expect(page.track.versions.map((v) => v.version)).toEqual([
      null,
      "Avicii Remix",
      "Tiesto Remix",
    ]);
    expect(page.track.versions[0]).toMatchObject({ current: true, sets: 0 });
    expect(page.track.versions[1]).toMatchObject({ sets: 1 });
  });

  it("link the same track again instead of creating a duplicate", async () => {
    const producer = uniq("Linker");
    const title = uniq("Same Tune");
    const first = await resolveTrack(db, { artist: producer, title, version: null });
    const second = await resolveTrack(db, { artist: producer, title, version: null });
    expect(first.created).toBe(true);
    expect(second).toMatchObject({ trackId: first.trackId, created: false });

    const extended = await resolveTrack(db, { artist: producer, title, version: "Extended Mix" });
    expect(extended.trackId).not.toBe(first.trackId);
  });

  it("queue a similar title for review and never merge it automatically", async () => {
    const producer = uniq("Reviewer");
    const base = `Midnight Signal ${tag}`;
    const first = await resolveTrack(db, { artist: producer, title: base, version: null });
    const typo = await resolveTrack(db, { artist: producer, title: `${base}s`, version: null });
    expect(typo).toMatchObject({ created: true, needsReview: true });
    expect(typo.trackId).not.toBe(first.trackId);
    const [entity] = await db.select().from(entities).where(eq(entities.id, typo.trackId));
    expect(entity?.mergedIntoId).toBeNull();
  });

  it("split collaborations into separate artists", async () => {
    const a = uniq("Collab A");
    const b = uniq("Collab B");
    const track = await resolveTrack(db, {
      artist: `${a} x ${b}`,
      title: uniq("Together"),
      version: null,
    });
    expect(track.artistIds).toHaveLength(2);
  });

  it("keep the track page indexable while at least two published sets play it", async () => {
    const producer = uniq("Popular");
    const title = uniq("Hit");
    const first = await createPublishedSet(uniq("First DJ"), [row(producer, title, true)]);
    const second = await createPublishedSet(uniq("Second DJ"), [row(producer, title, true)]);
    const [track] = await db.select().from(tracks).where(eq(tracks.title, title));
    expect(track).toMatchObject({ visibility: "published", indexable: true });

    const page = await getPublicTrackBySlug(db, track?.slug ?? "");
    expect(page.kind).toBe("found");
    if (page.kind === "found") expect(page.track.appearances).toHaveLength(2);

    // Taking sets down updates the track page too.
    await unpublishSet(db, second.setId);
    const [still] = await db.select().from(tracks).where(eq(tracks.title, title));
    expect(still).toMatchObject({ visibility: "published", indexable: false });
    await unpublishSet(db, first.setId);
    const [after] = await db.select().from(tracks).where(eq(tracks.title, title));
    expect(after?.indexable).toBe(false);
  });

  it("show on the public set page with a link to the track", async () => {
    const dj = uniq("Linked DJ");
    const title = uniq("Linked");
    const { form } = await createPublishedSet(dj, [row(uniq("Artist"), title, true)]);
    const [set] = await db.select().from(djSets).where(eq(djSets.displayTitle, form.displayTitle));
    const lookup = await getPublicSetBySlug(db, set?.slug ?? "");
    expect(lookup.kind).toBe("found");
    if (lookup.kind !== "found") return;
    expect(lookup.set.entries[0]?.trackSlug).toBeTruthy();
    expect(lookup.set.performers[0]).toMatchObject({ name: dj, isPublic: true });
  });
});

describe("artist aliases", () => {
  it("adds an alias and refuses a name used by another artist", async () => {
    const main = await resolveArtistName(db, uniq("Main Name"));
    const otherName = uniq("Other Artist");
    await resolveArtistName(db, otherName);
    expect(await addArtistAlias(db, main.artistId, uniq("Old Name"))).toEqual({ ok: true });
    const clash = await addArtistAlias(db, main.artistId, otherName);
    expect(clash.ok).toBe(false);
  });

  it("resolves a set performer through the alias", async () => {
    const dj = uniq("Aliased DJ");
    const oldName = uniq("Former Name");
    await createPublishedSet(dj, []);
    const artist = await artistByName(dj);
    if (!artist) throw new Error("artist missing");
    await addArtistAlias(db, artist.id, oldName);
    const resolved = await resolveArtistName(db, oldName);
    expect(resolved).toMatchObject({ artistId: artist.id, created: false });
  });
});

describe("review queue", () => {
  it("merges two artists only on an explicit decision, with a redirect", async () => {
    const existingName = `Northern Lights Crew ${tag}`;
    const typoName = `Northern Light Crew ${tag}`;
    await createPublishedSet(existingName, []);
    await createPublishedSet(typoName, []);
    const existing = await artistByName(existingName);
    const typo = await artistByName(typoName);
    if (!existing || !typo) throw new Error("artists missing");

    const [item] = await db
      .select()
      .from(matchCandidates)
      .where(
        and(eq(matchCandidates.subjectId, typo.id), eq(matchCandidates.candidateId, existing.id)),
      );
    expect(item?.status).toBe("pending");
    // Not merged yet.
    expect((await getPublicArtistBySlug(db, typo.slug)).kind).toBe("found");
    expect(
      (await listPendingReviews(db, { q: typoName, kind: "artist" })).some(
        (r) => r.id === item?.id,
      ),
    ).toBe(true);

    const result = await db.transaction((tx) => acceptReview(tx, item?.id ?? ""));
    expect(result.ok).toBe(true);

    expect(await getPublicArtistBySlug(db, typo.slug)).toEqual({
      kind: "redirect",
      slug: existing.slug,
    });
    const page = await getPublicArtistBySlug(db, existing.slug);
    expect(page.kind).toBe("found");
    if (page.kind === "found") {
      expect(page.artist.aliases).toContain(typoName);
      expect(page.artist.sets).toHaveLength(2);
    }
  });

  it("keeps both records when the editor says they are different", async () => {
    const a = `Solar Echo ${tag}`;
    const b = `Solar Echoes ${tag}`;
    await resolveArtistName(db, a);
    const second = await resolveArtistName(db, b);
    expect(second.needsReview).toBe(true);
    const [item] = await db
      .select()
      .from(matchCandidates)
      .where(eq(matchCandidates.subjectId, second.artistId));
    await rejectReview(db, item?.id ?? "");
    const [after] = await db
      .select()
      .from(matchCandidates)
      .where(eq(matchCandidates.id, item?.id ?? ""));
    expect(after?.status).toBe("rejected");
    const [entity] = await db.select().from(entities).where(eq(entities.id, second.artistId));
    expect(entity?.mergedIntoId).toBeNull();
  });

  it("merges duplicate tracks and moves their plays", async () => {
    const producer = uniq("Track Merger");
    const base = `Golden Hour ${tag}`;
    await createPublishedSet(uniq("DJ One"), [row(producer, base, true)]);
    await createPublishedSet(uniq("DJ Two"), [row(producer, `${base}s`, true)]);
    const [original] = await db.select().from(tracks).where(eq(tracks.title, base));
    const [duplicate] = await db
      .select()
      .from(tracks)
      .where(eq(tracks.title, `${base}s`));
    if (!original || !duplicate) throw new Error("tracks missing");
    const [item] = await db
      .select()
      .from(matchCandidates)
      .where(eq(matchCandidates.subjectId, duplicate.id));
    expect(item?.kind).toBe("track");

    await db.transaction((tx) => acceptReview(tx, item?.id ?? ""));
    expect(await getPublicTrackBySlug(db, duplicate.slug)).toEqual({
      kind: "redirect",
      slug: original.slug,
    });
    const [merged] = await db.select().from(tracks).where(eq(tracks.id, original.id));
    // Two published sets now → indexable.
    expect(merged?.indexable).toBe(true);
  });
});
