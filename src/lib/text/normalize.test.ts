import { describe, expect, it } from "vitest";
import { normalizeName } from "@/lib/text/normalize";

describe("normalizeName", () => {
  it.each([
    ["Amélie Lens", "amelie lens"],
    ["AMELIE-LENS", "amelie lens"],
    ["  Above & Beyond ", "above and beyond"],
    ["Øystein Łódź Straße", "oystein lodz strasse"],
    ["DJ  Tennis!!", "dj tennis"],
    ["Fred again..", "fred again"],
    ["Ben Böhmer b2b Kölsch", "ben bohmer b2b kolsch"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeName(input)).toBe(expected);
  });

  it("keeps non-Latin letters instead of dropping them", () => {
    expect(normalizeName("ДЖ Иван")).toBe("дж иван");
  });

  it("returns an empty string for punctuation only", () => {
    expect(normalizeName("—!?")).toBe("");
  });
});
