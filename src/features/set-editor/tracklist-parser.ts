import { detectPlayStyle, type PlayStyle } from "@/features/dj-sets/play-styles";
import { parseTimestamp } from "./timestamps";

/**
 * Tracklist parsing, shared by the import (server) and the editor's "Paste tracklist" (browser).
 * Pure text processing — no network, no database.
 */

export type ProposalOrigin = "description" | "platform_tracklist" | "comment" | "pasted";

/**
 * One line of a suggested tracklist. Always a proposal: `identification` is never "identified",
 * because nothing parsed from text or platform data counts as confirmed.
 */
export type TrackProposal = {
  startSeconds: number | null;
  artist: string | null;
  title: string | null;
  version: string | null;
  identification: "proposed" | "unidentified";
  /** The source line exactly as written (cut to 300 characters), kept for review. */
  raw: string;
  origin: ProposalOrigin;
  /** Suggested from the words in the line ("mashup", "bootleg"…); "standard" otherwise. */
  playStyle?: PlayStyle;
  /** "w/ Artist – Title": played together with the previous track. */
  withPrevious?: boolean;
};

export type ParseOptions = {
  origin?: ProposalOrigin;
  /**
   * Lenient mode is for text a person pasted on purpose as a tracklist: plain "Artist - Title"
   * lines count even without a number or a time. Strict mode (descriptions, comments) needs one
   * of them, so ordinary sentences with a dash are not mistaken for tracks.
   */
  lenient?: boolean;
};

const MAX_LINES = 1000;
const MAX_LINE_LENGTH = 500;
const MAX_PROPOSALS = 300;
const MIN_TRACKS_FOR_TRACKLIST = 2;

const TIMESTAMP = String.raw`(?:\d{1,2}:)?\d{1,3}:\d{2}`;
/** Time at the start: "00:20", "[00:20]", "(1:02:03)", optionally followed by "-", "|", ":" or ".". */
const LEADING_TIME = new RegExp(String.raw`^[\[(]?(${TIMESTAMP})[\])]?(?:\s*[-–—|:.=]\s*|\s+)`);
/** Time at the end: "| 00:20", "[00:20]", "- (1:02:03)". */
const TRAILING_TIME = new RegExp(String.raw`(?:\s*[-–—|]\s*|\s+)[\[(]?(${TIMESTAMP})[\])]?$`);
/** "01.", "1)", "#12", "12 -" at the start of a line. */
const NUMBERING = /^(?:#?\d{1,3}[.)]|#\d{1,3}|\d{1,3}\s*[-–—|])\s*/;
const BULLET = /^(?:[-–—•*·>]+\s+|[=~+]+\s*)/;
/** Markdown link "[00:20](https://…)" → "00:20". */
const MARKDOWN_LINK = /\[([^\]]{0,200})\]\((?:https?:\/\/|www\.)[^)\s]{0,2000}\)/gi;
const BARE_URL = /(?:https?:\/\/|www\.)\S+/gi;
/** Separators between artist and title. */
const ARTIST_TITLE = /\s+[-–—]\s+|\s+[-–—](?=\S)|(?<=\S)[–—]\s+/;
const VERSION_WORDS =
  /\b(mix|remix|edit|dub|rework|version|bootleg|vip|flip|remaster(?:ed)?|instrumental|re-?edit|cut|mashup|refix|remode|reboot)\b/i;
const ID_VALUES = new Set(["id", "unknown", "?", "??", "???", "tba", "track id", "id id"]);
const DECORATION = /^[\s|•·*_~]+|[\s|•·*_~]+$/g;

const clean = (value: string) => value.replace(/\s+/g, " ").replace(DECORATION, "").trim();
const isIdValue = (value: string) => ID_VALUES.has(value.toLowerCase());

/**
 * Drops what tracklists add after a title in square brackets — the record label
 * ("[ASTRALWERKS (UMG)]", "[REVEALED]"), "[Free Download]" and the like. Square brackets that
 * name a version ("[Extended Mix]") stay: they are the track's version.
 */
export function stripLabel(text: string): string {
  let result = text;
  for (;;) {
    const match = /^(.*?)\s*\[([^\]]*)\]\s*$/.exec(result);
    if (!match || match[1] === undefined || VERSION_WORDS.test(match[2] ?? ""))
      return result.trim();
    result = match[1];
  }
}

/** Splits "Title (Someone Remix)" into title and version when the last brackets name a version. */
export function splitVersion(raw: string): { title: string; version: string | null } {
  const text = stripLabel(raw);
  const match = /^(.*?)\s*[([]([^()[\]]+)[)\]]\s*$/.exec(text);
  if (match?.[1] && match[2] && VERSION_WORDS.test(match[2])) {
    return { title: match[1].trim(), version: match[2].trim() };
  }
  return { title: text.trim(), version: null };
}

/** Removes links (keeping a markdown link's text, e.g. its timestamp) and decoration. */
function prepareLine(line: string): string {
  return (
    line
      .replace(MARKDOWN_LINK, "$1")
      // Emoji and symbols before the line ("🎵 00:00 …", "► Artist - Title").
      .replace(/^[^\p{L}\p{N}[(#=~+\-–—•*·>]+/u, "")
      // "01 00:01 Artist - Title": a track number before the time.
      .replace(/^#?\d{1,3}[.)]?\s+(?=[[(]?\d{1,2}:\d{2})/, "")
      // "12.30 Artist - Title" / "1.02.03 …": times written with dots.
      .replace(/^(\d{1,2})\.(\d{2})(?:\.(\d{2}))?(?=\s)/, (_m, a: string, b: string, c?: string) =>
        c ? `${a}:${b}:${c}` : `${a}:${b}`,
      )
      .replace(BARE_URL, " ")
      .replace(/\*\*|__|`/g, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function parseLine(line: string, options: Required<ParseOptions>): TrackProposal | null {
  const proposal = parseLineParts(line, options);
  if (!proposal) return null;
  const playStyle = detectPlayStyle(proposal);
  return { ...proposal, ...(playStyle !== "standard" ? { playStyle } : {}) };
}

function parseLineParts(line: string, options: Required<ParseOptions>): TrackProposal | null {
  const raw = line.trim().slice(0, 300);
  if (!raw || line.length > MAX_LINE_LENGTH) return null;

  let rest = prepareLine(line);
  let hasNumber = false;
  let startSeconds: number | null = null;

  rest = rest.replace(BULLET, "");
  if (NUMBERING.test(rest) && !LEADING_TIME.test(rest)) {
    rest = rest.replace(NUMBERING, "");
    hasNumber = true;
  }
  const leading = LEADING_TIME.exec(rest);
  if (leading?.[1]) {
    startSeconds = parseTimestamp(leading[1]);
    rest = rest.slice(leading[0].length).replace(BULLET, "");
    if (!hasNumber && NUMBERING.test(rest)) {
      rest = rest.replace(NUMBERING, "");
      hasNumber = true;
    }
  } else {
    const trailing = TRAILING_TIME.exec(rest);
    if (trailing?.[1]) {
      startSeconds = parseTimestamp(trailing[1]);
      rest = rest.slice(0, trailing.index);
    }
  }
  // "w/ Artist - Title" (1001Tracklists style): layered over the previous track.
  let withPrevious = false;
  const together = /^w\/\s*/i.exec(rest);
  if (together) {
    withPrevious = true;
    hasNumber = true;
    rest = rest.slice(together[0].length);
  }
  rest = clean(rest);
  if (!rest) return null;

  const hasTime = startSeconds !== null;
  const separatorMatch = ARTIST_TITLE.exec(rest);

  if (!separatorMatch) {
    // A line without "artist – title": only an "ID" or a numbered/timed title such as "Intro".
    if (!hasTime && !hasNumber) return null;
    if (isIdValue(rest)) {
      return {
        startSeconds,
        artist: null,
        title: null,
        version: null,
        identification: "unidentified",
        raw,
        origin: options.origin,
        ...(withPrevious ? { withPrevious } : {}),
      };
    }
    if (rest.length > 120 || (/[.!?]$/.test(rest) && rest.split(" ").length > 6)) return null; // a sentence, not a title
    const { title, version } = splitVersion(rest);
    return {
      startSeconds,
      artist: null,
      title,
      version,
      identification: "proposed",
      raw,
      origin: options.origin,
      ...(withPrevious ? { withPrevious } : {}),
    };
  }

  if (!hasTime && !hasNumber && !options.lenient) return null;

  const artist = clean(rest.slice(0, separatorMatch.index));
  const { title, version } = splitVersion(
    clean(rest.slice(separatorMatch.index + separatorMatch[0].length)),
  );
  if (!artist && !title) return null;

  const artistIsId = !artist || isIdValue(artist);
  const titleIsId = !title || isIdValue(title);
  return {
    startSeconds,
    artist: artistIsId ? null : artist,
    title: titleIsId ? null : title,
    version,
    identification: artistIsId || titleIsId ? "unidentified" : "proposed",
    raw,
    origin: options.origin,
    ...(withPrevious ? { withPrevious } : {}),
  };
}

const TRACKLIST_HEADING = /^\W*(track\s*-?\s*list|tracks|set\s*list|tl|playlist)\b[^\n]{0,40}$/i;

/**
 * Lines of plain "Artist - Title" tracklists (no numbers, no times) in descriptions and comments:
 * a run of lines under a "Tracklist" heading, or a run of at least five lines that nearly all read
 * as "Artist - Title". Ordinary prose with the odd dash stays out.
 */
function plainTracklistLines(lines: string[], options: Required<ParseOptions>): Set<number> {
  const result = new Set<number>();
  const looksLikeTrack = (line: string) => {
    const p = parseLineParts(line, { ...options, lenient: true });
    return Boolean(p && line.trim().length <= 160 && !/[.!?]\s*$/.test(line.trim()));
  };
  const strictTrack = (line: string) => Boolean(parseLineParts(line, options));
  let start = 0;
  while (start < lines.length) {
    while (start < lines.length && !lines[start]!.trim()) start += 1;
    let end = start;
    while (end < lines.length && lines[end]!.trim()) end += 1;
    // A heading inside the block: the list starts after it.
    const headingAt = lines
      .slice(start, end)
      .findIndex((line) => TRACKLIST_HEADING.test(line.trim()));
    const headedBefore = lines
      .slice(Math.max(0, start - 2), start)
      .some((line) => TRACKLIST_HEADING.test(line.trim()));
    const from = headingAt >= 0 ? start + headingAt + 1 : start;
    const block = lines.slice(from, end);
    const tracky = block.map(looksLikeTrack);
    const count = tracky.filter(Boolean).length;
    // Already numbered or timed: the strict reading is right, nothing to add.
    const plain = block.filter(strictTrack).length < count / 2;
    const headed = headingAt >= 0 || headedBefore;
    if (plain && ((headed && count >= 3) || (count >= 5 && count >= block.length * 0.7))) {
      tracky.forEach((ok, i) => {
        if (ok) result.add(from + i);
      });
    }
    start = end;
  }
  return result;
}

/**
 * Turns free text into tracklist proposals. Understands, among others:
 *   "00:00 Artist - Title (Extended Mix)", "[04:35] Artist – Title", "1:02:03 - ID - ID",
 *   "12. Artist — Title [Someone Remix]", "Artist - Title [1:10:00]",
 *   "02. Artist - Title | [00:20](https://youtube.com/…&t=20s)", "01. Intro | [00:00](…)".
 * Returns [] unless at least two lines look like tracks with an artist and a title.
 */
export function parseTracklistFromText(
  text: string | null | undefined,
  options: ParseOptions = {},
): TrackProposal[] {
  if (!text) return [];
  const resolved: Required<ParseOptions> = {
    origin: options.origin ?? "description",
    lenient: options.lenient ?? false,
  };
  const lines = text.split(/\r?\n/).slice(0, MAX_LINES);
  const plainBlock = resolved.lenient ? new Set<number>() : plainTracklistLines(lines, resolved);
  const proposals: TrackProposal[] = [];
  lines.forEach((line, index) => {
    if (proposals.length >= MAX_PROPOSALS) return;
    const proposal = parseLine(
      line,
      plainBlock.has(index) ? { ...resolved, lenient: true } : resolved,
    );
    if (proposal) proposals.push(proposal);
  });
  repairArtists(proposals);
  const tracks = proposals.filter((p) => p.artist && p.title).length;
  const ids = proposals.filter((p) => p.identification === "unidentified").length;
  return tracks + ids >= MIN_TRACKS_FOR_TRACKLIST || (resolved.lenient && proposals.length > 0)
    ? proposals
    : [];
}

const ONLY_TIME = new RegExp(String.raw`^[\[(]?(${TIMESTAMP})[\])]?$`);
const LEADING_NUMBER = /^(\d{1,3})\s+(?=\S)/;

/** Artist/title pair as read back from stored rows, fixed by {@link repairArtists}. */
export type ArtistRow = {
  startSeconds: number | null;
  artist: string | null;
  title: string | null;
  version: string | null;
  identification: "proposed" | "unidentified" | "identified";
};

/**
 * Fixes artists that are really something else, across one tracklist (rows change in place):
 * - "07:43" with the title "Artist - Title": the time went into the artist;
 * - "1 CHARMUR", "2 Fenrick"…: track numbers left before the artist (only when several rows
 *   carry rising numbers, so "070 Shake" or "10 Cees" alone stay as they are).
 * Returns how many rows changed.
 */
export function repairArtists(rows: ArtistRow[]): number {
  let changed = 0;
  for (const row of rows) {
    const time = row.artist ? ONLY_TIME.exec(row.artist.trim()) : null;
    if (!time) continue;
    const separator = row.title ? ARTIST_TITLE.exec(row.title) : null;
    row.startSeconds ??= parseTimestamp(time[1]!);
    if (separator && row.title) {
      const artist = clean(row.title.slice(0, separator.index));
      const split = splitVersion(clean(row.title.slice(separator.index + separator[0].length)));
      row.artist = isIdValue(artist) ? null : artist;
      row.title = split.title && !isIdValue(split.title) ? split.title : null;
      row.version = split.version ?? row.version;
    } else {
      row.artist = null;
    }
    if (!row.artist || !row.title) row.identification = "unidentified";
    changed += 1;
  }
  const numbered = rows
    .map((row, index) => ({
      row,
      index,
      match: row.artist ? LEADING_NUMBER.exec(row.artist) : null,
    }))
    .filter((n) => n.match !== null);
  const numbers = numbered.map((n) => Number(n.match![1]));
  const rising = numbers.every((n, i) => i === 0 || n >= numbers[i - 1]!);
  const distinct = new Set(numbers).size;
  if (numbered.length >= 4 && rising && distinct >= numbered.length * 0.8) {
    for (const { row, match } of numbered) {
      row.artist = row.artist!.slice(match![0].length).trim();
      changed += 1;
    }
  }
  return changed;
}

/** How useful a parsed tracklist is — used to pick the best of several sources. */
export function tracklistScore(proposals: readonly TrackProposal[]): number {
  return proposals.reduce(
    (sum, p) => sum + (p.artist && p.title ? 2 : 1) + (p.startSeconds !== null ? 1 : 0),
    0,
  );
}

/** Builds a proposal from structured platform data (e.g. Mixcloud sections). */
export function proposalFromParts(input: {
  startSeconds: number | null;
  artist: string | null;
  title: string | null;
}): TrackProposal | null {
  const artistText = input.artist ? clean(input.artist) : "";
  const titleText = input.title ? clean(input.title) : "";
  if (!artistText && !titleText) return null;
  const { title, version } = splitVersion(titleText);
  const isId = !artistText || !title || isIdValue(artistText) || isIdValue(title);
  return {
    startSeconds: input.startSeconds,
    artist: artistText && !isIdValue(artistText) ? artistText : null,
    title: title && !isIdValue(title) ? title : null,
    version,
    identification: isId ? "unidentified" : "proposed",
    raw: [artistText, titleText].filter(Boolean).join(" - ").slice(0, 300),
    origin: "platform_tracklist",
  };
}
