import { describe, expect, it } from "vitest";
import { detectPlayStyle } from "@/features/dj-sets/play-styles";
import { parseTracklistFromText } from "@/features/set-editor/tracklist-parser";
import { proposalsToEntries } from "@/features/set-editor/proposals";

describe("detectPlayStyle", () => {
  it("recognises clear words only", () => {
    expect(detectPlayStyle({ artist: "A", title: "One vs. Two" })).toBe("mashup");
    expect(detectPlayStyle({ artist: "A", title: "Song", version: "B Mashup" })).toBe("mashup");
    expect(detectPlayStyle({ artist: "A", title: "Song", version: "Acapella" })).toBe("acapella");
    expect(detectPlayStyle({ title: "Song", version: "A Cappella" })).toBe("acapella");
    expect(detectPlayStyle({ title: "Song", version: "X Bootleg" })).toBe("bootleg");
    expect(detectPlayStyle({ title: "Song", version: "ID Remix" })).toBe("remix");
    expect(detectPlayStyle({ title: "Song", version: "X Re-Edit" })).toBe("edit");
    // Released versions stay "as released".
    expect(detectPlayStyle({ title: "Song", version: "Radio Edit" })).toBe("standard");
    expect(detectPlayStyle({ title: "Song", version: "Someone Remix" })).toBe("standard");
    expect(detectPlayStyle({ title: "Vision", artist: "Vs Collective" })).toBe("standard");
  });
});

describe("tracklist lines with w/ and play styles", () => {
  it("keeps w/ rows with the previous track and suggests the style", () => {
    const proposals = parseTracklistFromText(
      [
        "01. Alpha - First Tune",
        "w/ Beta - Vocal (Acapella)",
        "02. Gamma - One vs. Two",
        "03. Delta - Track (Delta Bootleg)",
      ].join("\n"),
      { lenient: true },
    );
    expect(
      proposals.map((p) => [p.artist, p.withPrevious ?? false, p.playStyle ?? "standard"]),
    ).toEqual([
      ["Alpha", false, "standard"],
      ["Beta", true, "acapella"],
      ["Gamma", false, "mashup"],
      ["Delta", false, "bootleg"],
    ]);
    const entries = proposalsToEntries(proposals);
    expect(entries[1]).toMatchObject({ withPrevious: true, playStyle: "acapella" });
  });

  it("never makes the first row a w/ row", () => {
    const entries = proposalsToEntries(
      parseTracklistFromText("w/ Beta - Vocal\n02. Gamma - Tune", { lenient: true }),
    );
    expect(entries[0]?.withPrevious).toBe(false);
  });
});
