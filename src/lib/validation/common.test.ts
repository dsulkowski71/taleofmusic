import { describe, expect, it } from "vitest";
import { pageNumberSchema, slugify, slugSchema } from "@/lib/validation/common";

describe("slugify", () => {
  it("creates URL-safe slugs from names with diacritics and symbols", () => {
    expect(slugify("Amélie Lens @ Awakenings 2025")).toBe("amelie-lens-awakenings-2025");
    expect(slugify("Above & Beyond")).toBe("above-and-beyond");
    expect(slugify("  --Kölsch--  ")).toBe("kolsch");
  });

  it("produces values accepted by slugSchema", () => {
    expect(slugSchema.safeParse(slugify("Charlotte de Witte – Tomorrowland")).success).toBe(true);
  });
});

describe("slugSchema", () => {
  it("rejects uppercase, spaces and double hyphens", () => {
    expect(slugSchema.safeParse("Bad Slug").success).toBe(false);
    expect(slugSchema.safeParse("bad--slug").success).toBe(false);
    expect(slugSchema.safeParse("").success).toBe(false);
  });
});

describe("pageNumberSchema", () => {
  it("parses valid page numbers and falls back to 1", () => {
    expect(pageNumberSchema.parse("3")).toBe(3);
    expect(pageNumberSchema.parse("abc")).toBe(1);
    expect(pageNumberSchema.parse("-5")).toBe(1);
    expect(pageNumberSchema.parse(undefined)).toBe(1);
  });
});
