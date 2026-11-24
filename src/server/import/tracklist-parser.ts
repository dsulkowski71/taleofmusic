import { parseTimestamp } from "../../features/set-editor/timestamps";

export type ProposalOrigin = "description" | "platform_tracklist";

/**
 * One line of a suggested tracklist. Always a proposal: `identification` is never "identified",
 * because nothing parsed from a description or platform data counts as confirmed.
 */
export type TrackProposal = {
  startSeconds: number | null;
  artist: string | null;
  title: string | null;
  version: string | null;
  identification: "proposed" | "unidentified";
  /** The source line exactly as written, kept for review. */
  raw: string;
  origin: ProposalOrigin;
};

const MAX_LINES = 500;
const MAX_LINE_LENGTH = 300;
const MAX_PROPOSALS = 300;
const MIN_LINES_FOR_TRACKLIST = 2;

const TIMESTAMP = String.raw`(?:\d{1,2}:)?\d{1,3}:\d{2}`;
const LEADING = new RegExp(
  String.raw`^\s*(?:(?:\d{1,3}[.)]|#\d{1,3})\s*)?[\[(]?(${TIMESTAMP})[\])]?\s*(?:[-–—|:.]\s*)?`,
);
const TRAILING = new RegExp(String.raw`\s*[\[(]?(${TIMESTAMP})[\])]?\s*$`);
const NUMBERED = /^\s*(?:\d{1,3}[.)]|#\d{1,3})\s+/;
const SEPARATOR = /\s+[-–—]\s+/;
const VERSION_WORDS =
  /\b(mix|remix|edit|dub|rework|version|bootleg|vip|flip|remaster(?:ed)?|instrumental|re-?edit|cut)\b/i;
const ID_VALUES = new Set(["id", "unknown", "?", "??", "???", "tba"]);

/** Splits "Title (Someone Remix)" into title and version when the last brackets name a version. */
function splitVersion(text: string): { title: string; version: string | null } {
  const match = /^(.*?)\s*[([]([^()[\]]+)[)\]]\s*$/.exec(text);
  if (match?.[1] && match[2] && VERSION_WORDS.test(match[2])) {
    return { title: match[1].trim(), version: match[2].trim() };
  }
  return { title: text.trim(), version: null };
}

const clean = (value: string) => value.replace(/\s+/g, " ").trim();

function parseLine(line: string, origin: ProposalOrigin): TrackProposal | null {
  const raw = line.trim();
  if (!raw || raw.length > MAX_LINE_LENGTH || /https?:\/\/|www\./i.test(raw)) return null;

  let rest = raw;
  let startSeconds: number | null = null;
  const leading = LEADING.exec(rest);
  if (leading?.[1]) {
    startSeconds = parseTimestamp(leading[1]);
    rest = rest.slice(leading[0].length);
  } else {
    const trailing = TRAILING.exec(rest);
    if (trailing?.[1]) {
      startSeconds = parseTimestamp(trailing[1]);
      rest = rest.slice(0, trailing.index);
    } else if (NUMBERED.test(rest)) {
      rest = rest.replace(NUMBERED, "");
    } else {
      return null; // neither a timestamp nor a numbered line: not a tracklist line
    }
  }

  const parts = rest.split(SEPARATOR);
  if (parts.length < 2) return null; // "00:00 Intro" has no artist – title pair
  const artist = clean(parts[0] ?? "");
  const { title, version } = splitVersion(clean(parts.slice(1).join(" - ")));
  if (!artist || !title) return null;

  const isId = ID_VALUES.has(artist.toLowerCase()) || ID_VALUES.has(title.toLowerCase());
  return {
    startSeconds,
    artist: ID_VALUES.has(artist.toLowerCase()) ? null : artist,
    title: ID_VALUES.has(title.toLowerCase()) ? null : title,
    version,
    identification: isId ? "unidentified" : "proposed",
    raw,
    origin,
  };
}

/**
 * Finds tracklist-like lines in a free-text description ("00:00 Artist - Title (Remix)",
 * "1. Artist – Title", "Artist - Title [12:34]"). Returns [] unless at least two lines match,
 * so a single "Tickets - …" line is not mistaken for a tracklist.
 */
export function parseTracklistFromText(text: string | null | undefined): TrackProposal[] {
  if (!text) return [];
  const proposals: TrackProposal[] = [];
  for (const line of text.split(/\r?\n/).slice(0, MAX_LINES)) {
    const proposal = parseLine(line, "description");
    if (proposal) proposals.push(proposal);
    if (proposals.length >= MAX_PROPOSALS) break;
  }
  return proposals.length >= MIN_LINES_FOR_TRACKLIST ? proposals : [];
}

/** Builds proposals from structured platform data (e.g. Mixcloud sections). */
export function proposalFromParts(input: {
  startSeconds: number | null;
  artist: string | null;
  title: string | null;
}): TrackProposal | null {
  const artistText = input.artist ? clean(input.artist) : "";
  const titleText = input.title ? clean(input.title) : "";
  if (!artistText && !titleText) return null;
  const { title, version } = splitVersion(titleText);
  const isId =
    !artistText ||
    !title ||
    ID_VALUES.has(artistText.toLowerCase()) ||
    ID_VALUES.has(title.toLowerCase());
  return {
    startSeconds: input.startSeconds,
    artist: artistText && !ID_VALUES.has(artistText.toLowerCase()) ? artistText : null,
    title: title && !ID_VALUES.has(title.toLowerCase()) ? title : null,
    version,
    identification: isId ? "unidentified" : "proposed",
    raw: [artistText, titleText].filter(Boolean).join(" - "),
    origin: "platform_tracklist",
  };
}
