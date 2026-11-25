import { describe, expect, it } from "vitest";
import {
  buildSetJsonLd,
  embedUrlFor,
  evaluateSetIndexability,
  isAllowedThumbnail,
  serializeJsonLd,
  setDescription,
  setOccasionSentence,
  setPageHeading,
  setSeoTitle,
  youtubeTimeLink,
} from "@/features/dj-sets/seo";

describe("titles (project rule example)", () => {
  it("builds H1 and SEO title from the display title, without the brand", () => {
    expect(setPageHeading("Agents Of Time – AME Club Brazil")).toBe(
      "Agents Of Time – AME Club Brazil Tracklist",
    );
    expect(setSeoTitle("Agents Of Time – AME Club Brazil")).toBe(
      "Agents Of Time AME Club Brazil Tracklist",
    );
    expect(setSeoTitle("Agents Of Time – AME Club Brazil")).not.toMatch(/taleofmusic/i);
  });

  it("handles other separators and never doubles 'Tracklist'", () => {
    expect(setSeoTitle("A b2b B - Club | City")).toBe("A b2b B Club City Tracklist");
    expect(setPageHeading("A – B Tracklist")).toBe("A – B Tracklist");
    expect(setSeoTitle("A – B tracklist")).toBe("A B Tracklist");
  });
});

describe("setDescription", () => {
  it("uses only known facts and stays within 160 characters", () => {
    const description = setDescription({
      displayTitle: "Test Artist – Test Club",
      trackCount: 24,
      unidentifiedCount: 3,
      platforms: ["youtube", "soundcloud", "youtube"],
    });
    expect(description).toBe(
      "Tracklist of Test Artist – Test Club: 24 tracks (3 ID). Listen on YouTube and SoundCloud. See every track with its time.",
    );
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it("cuts whole sentences when the title is long", () => {
    const description = setDescription({
      displayTitle: "A".repeat(120),
      trackCount: 2,
      unidentifiedCount: 0,
      platforms: ["mixcloud"],
    });
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description.endsWith(".")).toBe(true);
  });
});

describe("set facts in the description and structured data", () => {
  it("adds where and when it was played, unless the title already says it", () => {
    expect(
      setDescription({
        displayTitle: "Test Artist – Main Stage",
        trackCount: 10,
        unidentifiedCount: 0,
        platforms: ["youtube"],
        occasion: "Tomorrowland 2025",
        place: "De Schorre, Boom",
        performedOn: "2025-07-20",
      }),
    ).toBe(
      "Tracklist of Test Artist – Main Stage: 10 tracks. Played at Tomorrowland 2025, De Schorre, Boom on 20 July 2025. Listen on YouTube.",
    );
    expect(
      setOccasionSentence({
        displayTitle: "Test Artist @ Tomorrowland 2025",
        occasion: "Tomorrowland 2025",
      }),
    ).toBeNull();
    expect(setOccasionSentence({ displayTitle: "X", performedOn: "not a date" })).toBeNull();
  });

  it("adds recordedAt only with known facts", () => {
    const base = {
      url: "https://taleofmusic.com/sets/x",
      siteUrl: "https://taleofmusic.com",
      displayTitle: "X – Y",
      performers: ["X"],
      publishedAt: null,
      image: null,
      confirmedTracks: [],
    };
    const [without] = buildSetJsonLd(base);
    expect(without).not.toHaveProperty("recordedAt");
    const [withShow] = buildSetJsonLd({
      ...base,
      performance: {
        name: "Awakenings 2025",
        startDate: "2025-06-28",
        place: { name: "Spaarnwoude", city: null, countryCode: "NL" },
      },
    });
    expect(withShow?.recordedAt).toEqual({
      "@type": "MusicEvent",
      name: "Awakenings 2025",
      startDate: "2025-06-28",
      location: {
        "@type": "Place",
        name: "Spaarnwoude",
        address: { "@type": "PostalAddress", addressCountry: "NL" },
      },
    });
  });
});

describe("evaluateSetIndexability", () => {
  const named = Array.from({ length: 5 }, (_, i) => ({
    artist: `A${i}`,
    title: `T${i}`,
    identification: "proposed",
  }));
  const good = {
    visibility: "published" as const,
    isMerged: false,
    performerCount: 1,
    sourceCount: 1,
    entries: named,
  };

  it("indexes a published set with performer, source and at least 5 named tracks", () => {
    expect(evaluateSetIndexability(good)).toEqual({ indexable: true, reasons: [] });
  });

  it.each([
    [{ visibility: "draft" as const }, /isn't published/],
    [{ visibility: "unlisted" as const }, /isn't published/],
    [{ isMerged: true }, /merged/],
    [{ performerCount: 0 }, /No performer/],
    [{ sourceCount: 0 }, /No source/],
    [{ entries: named.slice(0, 4) }, /Thin tracklist: 4/],
    [
      {
        entries: [
          ...named.slice(0, 4),
          { artist: null, title: null, identification: "unidentified" },
        ],
      },
      /Thin tracklist: 4/,
    ],
  ])("does not index %j", (override, reason) => {
    const result = evaluateSetIndexability({ ...good, ...override });
    expect(result.indexable).toBe(false);
    expect(result.reasons.join(" ")).toMatch(reason);
  });
});

describe("thumbnails", () => {
  it.each([
    "https://i.ytimg.com/vi/x/maxresdefault.jpg",
    "https://i1.sndcdn.com/a.jpg",
    "https://thumbnailer.mixcloud.com/a.jpg",
  ])("allows %s", (url) => expect(isAllowedThumbnail(url)).toBe(true));

  it.each([
    "http://i.ytimg.com/a.jpg",
    "https://evil.example/a.jpg",
    "https://i.ytimg.com.evil.example/a.jpg",
    "https://i.ytimg.com:8443/a.jpg",
    "javascript:alert(1)",
    null,
  ])("blocks %s", (url) => expect(isAllowedThumbnail(url)).toBe(false));
});

describe("embedUrlFor", () => {
  it("builds official embed URLs", () => {
    expect(
      embedUrlFor("youtube", "https://www.youtube.com/watch?v=abcDEF12345", "abcDEF12345"),
    ).toBe("https://www.youtube-nocookie.com/embed/abcDEF12345");
    expect(embedUrlFor("soundcloud", "https://soundcloud.com/a/b", "track:1")).toBe(
      "https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fa%2Fb&auto_play=false&visual=true",
    );
    expect(embedUrlFor("mixcloud", "https://www.mixcloud.com/a/b/", "a/b")).toBe(
      "https://www.mixcloud.com/widget/iframe/?hide_cover=1&feed=%2Fa%2Fb%2F",
    );
  });

  it("refuses ids or hosts that could inject another page", () => {
    expect(embedUrlFor("youtube", "https://www.youtube.com/watch?v=a%22onload", "x")).toBeNull();
    expect(embedUrlFor("soundcloud", "https://evil.example/a/b", "x")).toBeNull();
    expect(embedUrlFor("mixcloud", "http://www.mixcloud.com/a/b/", "x")).toBeNull();
  });

  it("links timestamps to YouTube", () => {
    expect(youtubeTimeLink("https://www.youtube.com/watch?v=abcDEF12345", 88.7)).toBe(
      "https://www.youtube.com/watch?v=abcDEF12345&t=88s",
    );
    expect(youtubeTimeLink("https://soundcloud.com/a/b", 1)).toBeNull();
  });
});

describe("JSON-LD", () => {
  const base = {
    url: "https://taleofmusic.com/sets/a-b",
    siteUrl: "https://taleofmusic.com",
    displayTitle: "A – B",
    performers: ["A"],
    publishedAt: new Date("2026-01-01T00:00:00Z"),
    image: null,
    confirmedTracks: [],
  };

  it("contains MusicPlaylist and BreadcrumbList, without tracks when none are confirmed", () => {
    const [playlist, breadcrumbs] = buildSetJsonLd(base);
    expect(playlist).toMatchObject({
      "@type": "MusicPlaylist",
      name: "A – B Tracklist",
      url: base.url,
    });
    expect(playlist).not.toHaveProperty("track");
    expect(playlist).not.toHaveProperty("numTracks");
    expect(playlist).not.toHaveProperty("image");
    expect(breadcrumbs).toMatchObject({ "@type": "BreadcrumbList" });
  });

  it("lists confirmed tracks only and allowed images only", () => {
    const [playlist] = buildSetJsonLd({
      ...base,
      image: "https://evil.example/x.jpg",
      confirmedTracks: [{ artist: "X", title: "Y" }],
    });
    expect(playlist).toMatchObject({
      numTracks: 1,
      track: [{ "@type": "MusicRecording", name: "Y" }],
    });
    expect(playlist).not.toHaveProperty("image");
  });

  it("can't break out of the script tag", () => {
    const json = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(json).not.toContain("</script>");
    expect(JSON.parse(json)).toEqual({ name: "</script><script>alert(1)</script>" });
  });
});
