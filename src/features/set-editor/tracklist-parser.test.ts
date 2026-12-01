import { describe, expect, it } from "vitest";
import { formatTimestamp, parseTimestamp } from "@/features/set-editor/timestamps";
import {
  parseTracklistFromText,
  proposalFromParts,
  tracklistScore,
} from "@/features/set-editor/tracklist-parser";

const row = (p: {
  startSeconds: number | null;
  artist: string | null;
  title: string | null;
  version: string | null;
}) => [p.startSeconds, p.artist, p.title, p.version];

describe("parseTracklistFromText — numbered list with markdown time links", () => {
  // Format reported by the owner: number, "Artist - Title", "|", [mm:ss](YouTube link with &t=).
  const text = [
    "01. Intro | [00:00](https://www.youtube.com/watch?v=abcDEF12345) ",
    "02. Test Artist - First Track | [00:20](https://www.youtube.com/watch?v=abcDEF12345&t=20s) ",
    "03. Duo One x Duo Two - Second Track | [01:28](https://www.youtube.com/watch?v=abcDEF12345&t=88s)",
    "04. Alias (Member A & Mem-ber B) - Third Track | [02:20](https://www.youtube.com/watch?v=abcDEF12345&t=140s)",
    "05. Remixed Artist - Fourth Track (Other Artist Remix) | [02:52](https://youtu.be/abcDEF12345?t=172)",
    "06. Last Artist - Fifth Track | [1:03:56](https://www.youtube.com/watch?v=abcDEF12345&t=3836s)",
  ].join("\n");

  const proposals = parseTracklistFromText(text);

  it("loads every line with its time, artist, title and version", () => {
    expect(proposals.map(row)).toEqual([
      [0, null, "Intro", null],
      [20, "Test Artist", "First Track", null],
      [88, "Duo One x Duo Two", "Second Track", null],
      [140, "Alias (Member A & Mem-ber B)", "Third Track", null],
      [172, "Remixed Artist", "Fourth Track", "Other Artist Remix"],
      [3836, "Last Artist", "Fifth Track", null],
    ]);
  });

  it("keeps everything as proposals", () => {
    expect(proposals.every((p) => p.identification === "proposed")).toBe(true);
  });
});

describe("parseTracklistFromText — other common formats", () => {
  const text = [
    "Recorded live. Tickets - see https://example.com",
    "Tracklist:",
    "00:00 Test Artist - First Track (Extended Mix)",
    "[04:35] Other Act – Second Track",
    "1:02:03 - ID - ID",
    "12. Numbered Artist — Numbered Title [Someone Remix]",
    "Plain Artist - Plain Title [1:10:00]",
    "• 1:20:00 Bullet Artist - Bullet Title",
    "Follow me - on everything",
    "Great set!! Loved the part at 45:10 when he dropped it, insane energy all night long.",
  ].join("\n");

  const proposals = parseTracklistFromText(text);

  it("recognises leading, trailing, bracketed and numbered formats", () => {
    expect(proposals.map(row)).toEqual([
      [0, "Test Artist", "First Track", "Extended Mix"],
      [275, "Other Act", "Second Track", null],
      [3723, null, null, null],
      [null, "Numbered Artist", "Numbered Title", "Someone Remix"],
      [4200, "Plain Artist", "Plain Title", null],
      [4800, "Bullet Artist", "Bullet Title", null],
    ]);
  });

  it("drops record labels and similar notes in square brackets after the title", () => {
    const rows = parseTracklistFromText(
      [
        "04:00 Kaskade - Disarm You (Illenium Remix) [ASTRALWERKS (UMG)]",
        "08:00 Armin van Buuren - Blah Blah Blah [ARMIND (ARMADA)] [Free Download]",
        "12:00 Gareth Emery - Concrete Angel [Extended Mix]",
      ].join("\n"),
    );
    expect(rows.map(row)).toEqual([
      [240, "Kaskade", "Disarm You", "Illenium Remix"],
      [480, "Armin van Buuren", "Blah Blah Blah", null],
      [720, "Gareth Emery", "Concrete Angel", "Extended Mix"],
    ]);
  });

  it("drops marks like “=” before the artist", () => {
    const rows = parseTracklistFromText(
      [
        "06:17 = Adriatique ft. Sissa - Disappear",
        "09:20 =Rafael - Gotta Be Cool (Y do I Remix)",
      ].join("\n"),
    );
    expect(rows.map(row)).toEqual([
      [377, "Adriatique ft. Sissa", "Disappear", null],
      [560, "Rafael", "Gotta Be Cool", "Y do I Remix"],
    ]);
  });

  it("marks IDs as unidentified — never identified", () => {
    expect(proposals[2]?.identification).toBe("unidentified");
    expect(proposals.some((p) => (p.identification as string) === "identified")).toBe(false);
  });

  it("keeps the original line for review", () => {
    expect(proposals[1]?.raw).toBe("[04:35] Other Act – Second Track");
  });

  it("ignores text that is not a tracklist", () => {
    expect(parseTracklistFromText("Tickets - available now\n00:00 Intro")).toEqual([]);
    expect(parseTracklistFromText("00:00 Only One - Track")).toEqual([]);
    expect(parseTracklistFromText("Artist A - Track A\nArtist B - Track B")).toEqual([]);
    expect(parseTracklistFromText(null)).toEqual([]);
  });

  it("keeps brackets that are not a mix name in the title", () => {
    const [first] = parseTracklistFromText("0:00 A - Title (Live)\n1:00 B - Other (feat. C)");
    expect(first).toMatchObject({ title: "Title (Live)", version: null });
  });

  it("keeps hyphenated names together", () => {
    const [first] = parseTracklistFromText("0:00 D-Block & S-te-Fan - Track\n1:00 B - C");
    expect(first).toMatchObject({ artist: "D-Block & S-te-Fan", title: "Track" });
  });
});

describe("parseTracklistFromText — lenient mode for pasted text", () => {
  it("accepts plain 'Artist - Title' lines without numbers or times", () => {
    const proposals = parseTracklistFromText("Artist A - Track A\nArtist B - Track B (VIP Mix)", {
      lenient: true,
      origin: "pasted",
    });
    expect(proposals.map(row)).toEqual([
      [null, "Artist A", "Track A", null],
      [null, "Artist B", "Track B", "VIP Mix"],
    ]);
    expect(proposals[0]?.origin).toBe("pasted");
  });

  it("accepts a single pasted track", () => {
    expect(parseTracklistFromText("Artist A - Track A", { lenient: true })).toHaveLength(1);
  });
});

describe("tracklistScore", () => {
  it("prefers complete rows with times", () => {
    const full = parseTracklistFromText("0:00 A - B\n1:00 C - D");
    const noTimes = parseTracklistFromText("1. A - B\n2. C - D");
    expect(tracklistScore(full)).toBeGreaterThan(tracklistScore(noTimes));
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

describe("parseTracklistFromText — tracklists as people write them on YouTube", () => {
  it("reads a plain Artist - Title list under a Tracklist heading", () => {
    const text = [
      "Recorded live at the festival. Thanks for watching!",
      "",
      "Tracklist:",
      "Adriatique - Disappear",
      "Kevin de Vries - Dance With Me",
      "Anyma - Eternity",
      "ID - ID",
      "",
      "Follow us - on all platforms",
    ].join("\n");
    const proposals = parseTracklistFromText(text);
    expect(proposals.map((p) => p.title)).toEqual(["Disappear", "Dance With Me", "Eternity", null]);
  });

  it("reads a long plain list without a heading, but not prose with a dash", () => {
    const list = Array.from({ length: 6 }, (_, i) => `Artist ${i} - Title ${i}`).join("\n");
    expect(parseTracklistFromText(list)).toHaveLength(6);
    expect(parseTracklistFromText("Live from Ibiza - what a night\nBig thanks - to all")).toEqual(
      [],
    );
  });

  it("understands emoji bullets and times written with dots", () => {
    const text = "🎵 00:00 Artist A - First\n► 03.45 Artist B - Second\n1.02.03 Artist C - Third";
    const proposals = parseTracklistFromText(text);
    expect(proposals.map((p) => [p.startSeconds, p.artist])).toEqual([
      [0, "Artist A"],
      [225, "Artist B"],
      [3723, "Artist C"],
    ]);
  });
});

describe("artists that are really a time or a track number", () => {
  it("moves a time out of the artist", () => {
    const parsed = parseTracklistFromText(
      ["▶00:00 - Hard Bass 2026 - Intro", "▶01:42 - Warface & Frequencerz - Menace"].join("\n"),
    );
    expect(parsed[1]).toMatchObject({
      startSeconds: 102,
      artist: "Warface & Frequencerz",
      title: "Menace",
    });
  });

  it("drops rising track numbers before the artist but keeps names that start with a number", () => {
    const parsed = parseTracklistFromText(
      [
        "0:32 1 CHARMUR - Touch Me",
        "3:10 2 CIElll - To Pieces",
        "6:00 3 Fenrick - Dance Is Math",
        "9:00 4 070 Shake - Cocoon",
      ].join("\n"),
    );
    expect(parsed.map((p) => p.artist)).toEqual(["CHARMUR", "CIElll", "Fenrick", "070 Shake"]);
    const names = parseTracklistFromText(
      ["00:00 070 Shake - Cocoon", "03:00 10 Cees - Pluto"].join("\n"),
    );
    expect(names.map((p) => p.artist)).toEqual(["070 Shake", "10 Cees"]);
  });
});
