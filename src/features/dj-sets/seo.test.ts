import { describe, expect, it } from "vitest";
import {
  buildSetJsonLd,
  embedUrlFor,
  evaluateSetIndexability,
  isAllowedThumbnail,
  playableSet,
  serializeJsonLd,
  setDescription,
  setOccasionSentence,
  setPageHeading,
  setSeoTitle,
  youtubeTimeLink,
} from "@/features/dj-sets/seo";

describe("titles (owner's rule example)", () => {
  it("shows the public name as the H1 and adds TRACKLIST for search results, without the brand", () => {
    expect(setPageHeading("Massano - Live from Medellín 2026")).toBe(
      "Massano - Live from Medellín 2026",
    );
    expect(setSeoTitle("Massano - Live from Medellín 2026")).toBe(
      "Massano - Live from Medellín 2026 TRACKLIST",
    );
    expect(setSeoTitle("Massano - Live from Medellín 2026")).not.toMatch(/taleofmusic/i);
  });

  it("shortens long names to fit a search result, keeping the performer and the year", () => {
    const title = setSeoTitle(
      "Kevin de Vries - Historic Virginia Key Beach Park for We Belong Here: Miami 2026",
    );
    expect(title).toBe("Kevin de Vries - We Belong Here: Miami 2026 TRACKLIST");
    const long = setSeoTitle(
      "Armin van Buuren - A State of Trance Celebration Weekend Main Stage Closing Set 2026",
    );
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long).toMatch(/^Armin van Buuren - A State of Trance.* 2026 TRACKLIST$/);
  });

  it("never doubles 'Tracklist'", () => {
    expect(setPageHeading("A - B Tracklist")).toBe("A - B");
    expect(setSeoTitle("A - B tracklist")).toBe("A - B TRACKLIST");
    expect(setSeoTitle("A  -  B")).toBe("A - B TRACKLIST");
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

  it("names a few tracks and the genre when they fit", () => {
    const description = setDescription({
      displayTitle: "Kevin de Vries - We Belong Here Miami 2026",
      trackCount: 21,
      unidentifiedCount: 3,
      platforms: ["youtube"],
      topTracks: ["Adriatique – Disappear", "Kevin de Vries – Dance With Me"],
      genres: ["Melodic House & Techno"],
    });
    // Both tracks plus the genre would run past 160 characters: the genre stays, one track fits.
    expect(description).toContain("With Adriatique – Disappear.");
    expect(description).toContain("Melodic House & Techno.");
    expect(
      setDescription({
        displayTitle: "A - B",
        trackCount: 2,
        unidentifiedCount: 0,
        platforms: [],
        topTracks: ["C – D"],
        genres: ["Trance"],
      }),
    ).toContain("With C – D. Trance.");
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

  it("adds where and when it was recorded without an Event object", () => {
    const base = {
      url: "https://taleofmusic.com/sets/x",
      siteUrl: "https://taleofmusic.com",
      displayTitle: "X – Y",
      performers: ["X"],
      publishedAt: null,
      image: null,
      tracks: [],
    };
    const [without] = buildSetJsonLd(base);
    expect(without).not.toHaveProperty("locationCreated");
    const [withShow] = buildSetJsonLd({
      ...base,
      performance: {
        name: "Awakenings 2025",
        startDate: "2025-06-28",
        place: { name: "Spaarnwoude", city: null, countryCode: "NL" },
      },
    });
    expect(withShow).not.toHaveProperty("recordedAt");
    expect(withShow?.dateCreated).toBe("2025-06-28");
    expect(withShow?.locationCreated).toEqual({
      "@type": "Place",
      name: "Spaarnwoude",
      address: { "@type": "PostalAddress", addressCountry: "NL" },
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

  it("indexes a set without a recording when 10 tracks are named", () => {
    const ten = Array.from({ length: 10 }, (_, i) => ({
      artist: `A${i}`,
      title: `T${i}`,
      identification: "proposed",
    }));
    expect(evaluateSetIndexability({ ...good, sourceCount: 0, entries: ten }).indexable).toBe(true);
  });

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

  it("builds embeds that start playing for the set page player", () => {
    expect(
      embedUrlFor("mixcloud", "https://www.mixcloud.com/a/b/", "a/b", { autoplay: true }),
    ).toBe("https://www.mixcloud.com/widget/iframe/?hide_cover=1&autoplay=1&feed=%2Fa%2Fb%2F");
    expect(
      embedUrlFor("youtube", "https://www.youtube.com/watch?v=abcDEF12345", "abcDEF12345", {
        autoplay: true,
      }),
    ).toBe(
      "https://www.youtube-nocookie.com/embed/abcDEF12345?autoplay=1&playsinline=1&enablejsapi=1",
    );
  });

  it("prepares a set for the player, or nothing when no source can be embedded", () => {
    const set = playableSet({
      slug: "a-b",
      title: "A - B 2026",
      performers: ["A", "C"],
      sources: [
        {
          platform: "mixcloud",
          url: "https://www.mixcloud.com/a/b/",
          externalId: "a/b",
          thumbnailUrl: "https://evil.example/x.jpg",
        },
        {
          platform: "youtube",
          url: "https://www.youtube.com/watch?v=abcDEF12345",
          externalId: "abcDEF12345",
          thumbnailUrl: "https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg",
        },
      ],
    });
    expect(set).toMatchObject({
      slug: "a-b",
      performers: "A, C",
      thumbnailUrl: "https://i.ytimg.com/vi/abcDEF12345/hqdefault.jpg",
      sources: [{ platformName: "Mixcloud" }, { platformName: "YouTube" }],
    });
    expect(
      playableSet({
        slug: "x",
        title: "X",
        performers: [],
        sources: [
          {
            platform: "soundcloud",
            url: "https://evil.example/a",
            externalId: "x",
            thumbnailUrl: null,
          },
        ],
      }),
    ).toBeNull();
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
    tracks: [],
  };

  it("contains MusicPlaylist and BreadcrumbList, without tracks when none are confirmed", () => {
    const [playlist, breadcrumbs] = buildSetJsonLd(base);
    expect(playlist).toMatchObject({
      "@type": "MusicPlaylist",
      name: "A – B",
      url: base.url,
    });
    expect(playlist).not.toHaveProperty("track");
    expect(playlist).not.toHaveProperty("numTracks");
    expect(playlist).not.toHaveProperty("image");
    expect(breadcrumbs).toMatchObject({ "@type": "BreadcrumbList" });
  });

  it("lists the named tracks with their pages, the genre, and allowed images only", () => {
    const [playlist] = buildSetJsonLd({
      ...base,
      image: "https://evil.example/x.jpg",
      tracks: [{ artist: "X", title: "Y", url: "https://taleofmusic.com/tracks/x-y" }],
      genres: ["Trance"],
    });
    expect(playlist).toMatchObject({
      numTracks: 1,
      genre: ["Trance"],
      track: [
        {
          "@type": "MusicRecording",
          name: "Y",
          byArtist: { name: "X" },
          url: "https://taleofmusic.com/tracks/x-y",
        },
      ],
    });
    expect(playlist).not.toHaveProperty("image");
  });

  it("can't break out of the script tag", () => {
    const json = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(json).not.toContain("</script>");
    expect(JSON.parse(json)).toEqual({ name: "</script><script>alert(1)</script>" });
  });
});
