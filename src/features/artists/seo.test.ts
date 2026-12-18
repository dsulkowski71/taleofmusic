import { describe, expect, it } from "vitest";
import { buildArtistJsonLd, buildTrackJsonLd } from "@/features/artists/json-ld";
import {
  artistDescription,
  artistSeoTitle,
  evaluateArtistPage,
  evaluateTrackPage,
  trackDisplayName,
  trackSeoTitle,
  tidyTrackTitle,
} from "@/features/artists/seo";

describe("evaluateArtistPage", () => {
  const base = { isMerged: false, publishedSets: 0, indexableSets: 0, trackAppearances: 0 };

  it("keeps artists without published content private", () => {
    expect(evaluateArtistPage(base)).toMatchObject({ visibility: "draft", indexable: false });
  });

  it("publishes but does not index a thin page", () => {
    const result = evaluateArtistPage({ ...base, publishedSets: 1 });
    expect(result.visibility).toBe("published");
    expect(result.indexable).toBe(false);
    expect(result.reasons.join(" ")).toMatch(/Thin page/);
  });

  it("indexes artists with an indexed set or enough verified plays", () => {
    expect(evaluateArtistPage({ ...base, publishedSets: 1, indexableSets: 1 }).indexable).toBe(
      true,
    );
    expect(evaluateArtistPage({ ...base, trackAppearances: 1 }).indexable).toBe(false);
    expect(evaluateArtistPage({ ...base, trackAppearances: 3 }).indexable).toBe(true);
  });

  it("waits with a messy name", () => {
    const messy = evaluateArtistPage({ ...base, trackAppearances: 4, name: "Eric Prydz Private" });
    expect(messy).toMatchObject({ visibility: "published", indexable: false });
    expect(evaluateArtistPage({ ...base, trackAppearances: 4, name: "Eric Prydz" }).indexable).toBe(
      true,
    );
  });

  it("never shows merged artists", () => {
    expect(
      evaluateArtistPage({ ...base, isMerged: true, publishedSets: 5, indexableSets: 5 }),
    ).toMatchObject({ visibility: "draft", indexable: false });
  });
});

describe("evaluateTrackPage", () => {
  it("is visible from its first published set and indexed from its second", () => {
    expect(evaluateTrackPage({ isMerged: false, publishedSets: 0 }).visibility).toBe("draft");
    expect(evaluateTrackPage({ isMerged: false, publishedSets: 1 })).toMatchObject({
      visibility: "published",
      indexable: false,
    });
    expect(evaluateTrackPage({ isMerged: false, publishedSets: 2 })).toMatchObject({
      visibility: "published",
      indexable: true,
    });
    expect(evaluateTrackPage({ isMerged: true, publishedSets: 9 }).visibility).toBe("draft");
  });
});

describe("SEO text", () => {
  it("never puts the brand in titles", () => {
    expect(artistSeoTitle("Agents Of Time")).toBe("Agents Of Time DJ Sets & Tracklists");
    const track = { artists: ["DJ Isaac"], title: "I Want You", version: "Extended Mix" };
    expect(trackDisplayName(track)).toBe("DJ Isaac – I Want You (Extended Mix)");
    expect(trackSeoTitle(track)).toBe("DJ Isaac - I Want You (Extended Mix)");
    expect(
      trackSeoTitle({
        artists: ["Brennan Heart & Wildstylez"],
        title: "Born for the weekend",
        version: null,
      }),
    ).toBe("Brennan Heart & Wildstylez - Born For The Weekend");
    expect(tidyTrackTitle("deadmau5 track")).toBe("deadmau5 track");
    expect(tidyTrackTitle("I Want You")).toBe("I Want You");
    expect(tidyTrackTitle("Ghosts n Stuff")).toBe("Ghosts n Stuff");
    for (const title of [artistSeoTitle("X"), trackSeoTitle(track)]) {
      expect(title.toLowerCase()).not.toContain("taleofmusic");
    }
  });

  it("keeps descriptions within 160 characters", () => {
    expect(
      artistDescription({ name: "A".repeat(200), sets: 3, tracks: 4 }).length,
    ).toBeLessThanOrEqual(160);
    expect(artistDescription({ name: "Agents Of Time", sets: 1, tracks: 0 })).toContain("1 DJ set");
  });
});

describe("JSON-LD", () => {
  it("adds alternate names only when there are aliases", () => {
    const withAlias = buildArtistJsonLd({
      url: "https://x.test/artists/a",
      name: "A",
      aliases: ["B"],
      sets: [],
    });
    expect(withAlias).toMatchObject({ "@type": "MusicGroup", alternateName: ["B"] });
    const without = buildArtistJsonLd({
      url: "https://x.test/artists/a",
      name: "A",
      aliases: [],
      sets: [],
    });
    expect(without).not.toHaveProperty("alternateName");
  });

  it("describes a recording with its artists", () => {
    const data = buildTrackJsonLd({
      url: "https://x.test/tracks/t",
      title: "T",
      version: "VIP",
      artists: [{ name: "A", url: null }],
    });
    expect(data).toMatchObject({
      "@type": "MusicRecording",
      name: "T (VIP)",
      byArtist: [{ "@type": "MusicGroup", name: "A" }],
    });
  });
});
