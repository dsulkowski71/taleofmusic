import { describe, expect, it } from "vitest";
import { parseArtistCredits, parseRemixCredits } from "@/features/tracks/credits";

const unknown = () => false;

describe("parseArtistCredits", () => {
  it("keeps a single artist whole", () => {
    expect(parseArtistCredits("DJ Isaac", unknown)).toEqual([{ name: "DJ Isaac", role: "main" }]);
  });

  it("splits collaborations on x, vs and commas", () => {
    expect(parseArtistCredits("Da Tweekaz x Crystal Lake", unknown)).toEqual([
      { name: "Da Tweekaz", role: "main" },
      { name: "Crystal Lake", role: "main" },
    ]);
    expect(parseArtistCredits("Headhunterz vs Wildstylez", unknown).map((c) => c.name)).toEqual([
      "Headhunterz",
      "Wildstylez",
    ]);
    expect(parseArtistCredits("A, B", unknown).map((c) => c.name)).toEqual(["A", "B"]);
  });

  it("never splits on & (names like Above & Beyond)", () => {
    expect(parseArtistCredits("Above & Beyond", unknown)).toEqual([
      { name: "Above & Beyond", role: "main" },
    ]);
  });

  it("marks feat. and ft. artists as featured", () => {
    expect(parseArtistCredits("Armin van Buuren feat. Trevor Guthrie", unknown)).toEqual([
      { name: "Armin van Buuren", role: "main" },
      { name: "Trevor Guthrie", role: "featured" },
    ]);
    expect(parseArtistCredits("A ft. B", unknown).map((c) => c.role)).toEqual(["main", "featured"]);
  });
});

describe("parseRemixCredits", () => {
  it("finds the remixer in the version", () => {
    expect(parseRemixCredits("Sub Zero Project Remix")).toEqual([
      { name: "Sub Zero Project", role: "remixer" },
    ]);
  });

  it("ignores generic versions", () => {
    expect(parseRemixCredits("Extended Mix")).toEqual([]);
    expect(parseRemixCredits("Radio Edit")).toEqual([]);
    expect(parseRemixCredits(null)).toEqual([]);
    expect(parseRemixCredits("")).toEqual([]);
  });
});
