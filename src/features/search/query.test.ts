import { describe, expect, it } from "vitest";
import {
  MAX_PAGE,
  MAX_QUERY_WORDS,
  parseQuery,
  searchHref,
  searchParamsSchema,
} from "@/features/search/query";

describe("parseQuery", () => {
  it("normalises case, diacritics and punctuation like stored names", () => {
    expect(parseQuery("  Amélie LENS ")).toMatchObject({
      normalized: "amelie lens",
      display: "Amélie LENS",
    });
    expect(parseQuery("Łódź")?.normalized).toBe("lodz");
    expect(parseQuery("Above & Beyond")?.words).toContain("and");
  });

  it("refuses queries that are too short after normalisation", () => {
    expect(parseQuery("a")).toBeNull();
    expect(parseQuery("!!")).toBeNull();
    expect(parseQuery("   ")).toBeNull();
    expect(parseQuery("ab")).not.toBeNull();
  });

  it("limits the number of words and drops duplicates", () => {
    const parsed = parseQuery("one two three four five six seven eight two");
    expect(parsed?.words).toHaveLength(MAX_QUERY_WORDS);
    expect(new Set(parsed?.words).size).toBe(parsed?.words.length);
  });

  it("keeps SQL wildcards out of the words", () => {
    expect(parseQuery("100% _techno_")?.words.join(" ")).toMatch(/^[a-z0-9 ]+$/);
  });
});

describe("searchParamsSchema", () => {
  it("falls back to defaults for invalid values", () => {
    expect(
      searchParamsSchema.parse({
        q: ["x", "y"],
        type: "drop table",
        page: "9999",
        sort: "evil",
        year: "abc",
        at: "?",
      }),
    ).toEqual({ q: "x", type: "all", page: 1, sort: "relevance", year: undefined, at: "any" });
    expect(searchParamsSchema.parse({ page: String(MAX_PAGE) }).page).toBe(MAX_PAGE);
    expect(searchParamsSchema.parse({ type: "set", year: "2025" })).toMatchObject({
      type: "set",
      year: 2025,
    });
  });
});

describe("searchHref", () => {
  it("keeps only non-default parameters", () => {
    expect(searchHref({ q: "techno" })).toBe("/search?q=techno");
    expect(
      searchHref({ q: "techno", type: "set", page: 2, sort: "newest", year: 2024, at: "festival" }),
    ).toBe("/search?q=techno&type=set&page=2&sort=newest&year=2024&at=festival");
    // Set filters don't leak into other result types.
    expect(searchHref({ q: "techno", type: "artist", sort: "newest" })).toBe(
      "/search?q=techno&type=artist",
    );
  });
});
