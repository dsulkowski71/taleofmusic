import { describe, expect, it } from "vitest";
import { parseTracklistFromText, proposalFromParts } from "@/server/import/tracklist-parser";
import { formatTimestamp, parseTimestamp } from "@/features/set-editor/timestamps";

describe("parseTracklistFromText", () => {
  const text = [
    "Recorded live. Tickets - see https://example.com",
    "Tracklist:",
    "00:00 Test Artist - First Track (Extended Mix)",
    "[04:35] Other Act – Second Track",
    "1:02:03 - ID - ID",
    "12. Numbered Artist — Numbered Title [Someone Remix]",
    "Plain Artist - Plain Title [1:10:00]",
    "00:00 Intro",
    "Follow me - on everything",
  ].join("\n");

  const proposals = parseTracklistFromText(text);

  it("finds tracklist lines in several common formats", () => {
    expect(proposals.map((p) => [p.startSeconds, p.artist, p.title, p.version])).toEqual([
      [0, "Test Artist", "First Track", "Extended Mix"],
      [275, "Other Act", "Second Track", null],
      [3723, null, null, null],
      [null, "Numbered Artist", "Numbered Title", "Someone Remix"],
      [4200, "Plain Artist", "Plain Title", null],
    ]);
  });

  it("marks IDs as unidentified and everything else as proposed — never identified", () => {
    expect(proposals.map((p) => p.identification)).toEqual([
      "proposed",
      "proposed",
      "unidentified",
      "proposed",
      "proposed",
    ]);
  });

  it("keeps the original line for review", () => {
    expect(proposals[1]?.raw).toBe("[04:35] Other Act – Second Track");
  });

  it("ignores lines with links, chapters without artist – title, and single matches", () => {
    expect(parseTracklistFromText("Tickets - available now\n00:00 Intro")).toEqual([]);
    expect(parseTracklistFromText("00:00 Only One - Track")).toEqual([]);
    expect(parseTracklistFromText(null)).toEqual([]);
  });

  it("keeps a version that is not a mix name as part of the title", () => {
    const [first] = parseTracklistFromText("0:00 A - Title (Live)\n1:00 B - Other (feat. C)");
    expect(first).toMatchObject({ title: "Title (Live)", version: null });
  });
});

describe("proposalFromParts", () => {
  it("builds a proposal from structured data", () => {
    expect(
      proposalFromParts({ startSeconds: 60, artist: "A", title: "B (VIP Mix)" }),
    ).toMatchObject({
      startSeconds: 60,
      artist: "A",
      title: "B",
      version: "VIP Mix",
      identification: "proposed",
      origin: "platform_tracklist",
    });
  });

  it("returns null for empty rows and ID for missing parts", () => {
    expect(proposalFromParts({ startSeconds: null, artist: "", title: "" })).toBeNull();
    expect(proposalFromParts({ startSeconds: 0, artist: "A", title: null })?.identification).toBe(
      "unidentified",
    );
  });
});

describe("timestamps", () => {
  it.each([
    ["0:00", 0],
    ["4:35", 275],
    ["04:35", 275],
    ["75:10", 4510],
    ["1:02:03", 3723],
  ])("parses %s", (input, seconds) => {
    expect(parseTimestamp(input)).toBe(seconds);
  });

  it.each(["", "4:60", "1:75:00", "abc", "1:2", "99:00:00"])("rejects %s", (input) => {
    expect(parseTimestamp(input)).toBeNull();
  });

  it("formats seconds", () => {
    expect(formatTimestamp(275)).toBe("4:35");
    expect(formatTimestamp(3723)).toBe("1:02:03");
    expect(formatTimestamp(0)).toBe("0:00");
  });
});
