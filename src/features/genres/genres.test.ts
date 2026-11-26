import { describe, expect, it } from "vitest";
import { detectGenres, genreName, GENRES } from "@/features/genres/genres";

describe("genres", () => {
  it("has unique slugs and names", () => {
    expect(new Set(GENRES.map((g) => g.slug)).size).toBe(GENRES.length);
    expect(genreName("drum-and-bass")).toBe("Drum & Bass");
  });

  it("reads genres from a title or description, in the order they appear", () => {
    expect(detectGenres("Cybermauz In The Mix 514 (Trance Session XL)")).toEqual(["trance"]);
    expect(detectGenres("Melodic Techno mix live at Afterlife")).toEqual(["melodic-house-techno"]);
    expect(detectGenres("Uplifting Trance classics")).toEqual(["uplifting-trance"]);
    expect(detectGenres("Tech House & Afro House sunset")).toEqual(["tech-house", "afro-house"]);
    expect(detectGenres("Qlimax 2023 | Mainstage")).toEqual(["hardstyle", "big-room"]);
    expect(detectGenres("Housewarming party")).toEqual([]);
  });
});
