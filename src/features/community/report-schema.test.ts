import { describe, expect, it } from "vitest";
import { reportSchema, toSitePath } from "@/features/community/report-schema";

describe("toSitePath", () => {
  const site = "https://taleofmusic.com";
  it("keeps only paths on this site", () => {
    expect(toSitePath("https://taleofmusic.com/sets/abc?x=1", site)).toBe("/sets/abc?x=1");
    expect(toSitePath("/artists/x", site)).toBe("/artists/x");
    expect(toSitePath("https://evil.example/sets/abc", site)).toBeNull();
    expect(toSitePath("javascript:alert(1)", site)).toBeNull();
    expect(toSitePath("", site)).toBeNull();
  });
});

describe("reportSchema", () => {
  const base = {
    reason: "wrong_information",
    page: "/sets/abc",
    details: "Track 4 is by another artist, see the label page.",
    name: "",
    email: "",
  };
  it("accepts an anonymous report and validates the optional email", () => {
    expect(reportSchema.safeParse(base).success).toBe(true);
    expect(reportSchema.safeParse({ ...base, email: "not-an-email" }).success).toBe(false);
    expect(reportSchema.safeParse({ ...base, details: "short" }).success).toBe(false);
    expect(reportSchema.safeParse({ ...base, website: "bot" }).success).toBe(false);
  });
});
