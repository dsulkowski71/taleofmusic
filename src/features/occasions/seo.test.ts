import { describe, expect, it } from "vitest";
import { buildOccasionEventJsonLd } from "@/features/occasions/json-ld";
import {
  editionName,
  editionSlugBase,
  eventSeoTitle,
  evaluateOccasionPage,
  festivalSeoTitle,
  occasionDescription,
  placeLabel,
} from "@/features/occasions/seo";
import { slugify } from "@/lib/validation/common";

describe("evaluateOccasionPage", () => {
  it("is private without a published set", () => {
    expect(
      evaluateOccasionPage({ isMerged: false, publishedSets: 0, indexableSets: 0 }),
    ).toMatchObject({
      visibility: "draft",
      indexable: false,
    });
  });

  it("is public but not indexed with a single set", () => {
    const result = evaluateOccasionPage({ isMerged: false, publishedSets: 1, indexableSets: 1 });
    expect(result).toMatchObject({ visibility: "published", indexable: false });
    expect(result.reasons.join(" ")).toMatch(/Thin page/);
  });

  it("needs an indexed set to be indexed", () => {
    expect(
      evaluateOccasionPage({ isMerged: false, publishedSets: 3, indexableSets: 0 }).indexable,
    ).toBe(false);
    expect(
      evaluateOccasionPage({ isMerged: false, publishedSets: 2, indexableSets: 1 }).indexable,
    ).toBe(true);
  });

  it("never shows merged records", () => {
    expect(
      evaluateOccasionPage({ isMerged: true, publishedSets: 5, indexableSets: 5 }).visibility,
    ).toBe("draft");
  });
});

describe("names and addresses", () => {
  it("builds edition names and slugs", () => {
    expect(editionName("Tomorrowland", 2025, null)).toBe("Tomorrowland 2025");
    expect(editionName("Tomorrowland", 2025, "Weekend 2")).toBe("Tomorrowland 2025 Weekend 2");
    expect(editionSlugBase(2025, null, slugify)).toBe("2025");
    expect(editionSlugBase(2025, "Weekend 2", slugify)).toBe("2025-weekend-2");
  });

  it("keeps the brand out of titles", () => {
    for (const title of [
      festivalSeoTitle("Qlimax"),
      eventSeoTitle("AME Club Brazil", "2025-03-08"),
    ]) {
      expect(title.toLowerCase()).not.toContain("taleofmusic");
    }
    expect(eventSeoTitle("AME Club Brazil", "2025-03-08")).toBe(
      "AME Club Brazil 2025 DJ Sets & Tracklists",
    );
    expect(eventSeoTitle("AME Club Brazil", null)).toBe("AME Club Brazil DJ Sets & Tracklists");
  });

  it("shows only known parts of a place", () => {
    expect(placeLabel({ name: "Ziggo Dome", city: "Amsterdam", countryCode: "NL" })).toBe(
      "Ziggo Dome, Amsterdam, NL",
    );
    expect(placeLabel({ name: "Ziggo Dome", city: null, countryCode: null })).toBe("Ziggo Dome");
    expect(placeLabel(null)).toBeNull();
    expect(occasionDescription({ name: "X".repeat(300), sets: 2 }).length).toBeLessThanOrEqual(160);
  });
});

describe("event structured data", () => {
  it("is not emitted without a confirmed date", () => {
    expect(
      buildOccasionEventJsonLd({
        type: "Festival",
        url: "https://x.test/festivals/a/2025",
        name: "A 2025",
        startDate: null,
        endDate: null,
        place: null,
        sets: [],
      }),
    ).toBeNull();
  });

  it("uses only stored facts", () => {
    const data = buildOccasionEventJsonLd({
      type: "MusicEvent",
      url: "https://x.test/events/e",
      name: "E",
      startDate: "2025-03-08",
      endDate: null,
      place: { name: "Club", city: null, countryCode: "BR" },
      sets: [{ performers: [{ name: "DJ" }] }],
    });
    expect(data).toMatchObject({
      "@type": "MusicEvent",
      startDate: "2025-03-08",
      location: { name: "Club", address: { addressCountry: "BR" } },
      performer: [{ name: "DJ" }],
    });
    expect(data).not.toHaveProperty("endDate");
  });
});
