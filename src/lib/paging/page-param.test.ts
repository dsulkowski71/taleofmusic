import { describe, expect, it } from "vitest";
import { pagePath, parsePageParam } from "@/lib/paging/page-param";

describe("page parameter", () => {
  it("accepts whole numbers 1–1000 and falls back to 1", () => {
    expect(parsePageParam("3")).toBe(3);
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam(["2", "3"])).toBe(1);
    expect(parsePageParam("0")).toBe(1);
    expect(parsePageParam("-4")).toBe(1);
    expect(parsePageParam("abc")).toBe(1);
    expect(parsePageParam("1001")).toBe(1);
  });

  it("keeps page 1 without a parameter", () => {
    expect(pagePath("/sets", 1)).toBe("/sets");
    expect(pagePath("/sets", 2)).toBe("/sets?page=2");
  });
});
