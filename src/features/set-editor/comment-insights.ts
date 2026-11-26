import { parseTracklistFromText } from "@/features/set-editor/tracklist-parser";
import { parseTimestamp } from "@/features/set-editor/timestamps";

/**
 * What listeners say in the comments under a set, read from the times they mention:
 * - "ID at 22:00?" → people asking what plays there,
 * - "22:00 is Kaskade - Disarm You" → an answer (becomes a moderated suggestion),
 * - "45:12 🔥", "that drop at 1:02:00" → a moment people love.
 * Only these counts and proposed names are kept — never who wrote what, nor the comment.
 */
export type CommentMoment = { seconds: number; asked: number; loved: number };
export type CommentAnswer = {
  seconds: number;
  artist: string;
  title: string;
  version: string | null;
  mentions: number;
};

const TIME = /(?<![\d:])(\d{1,2}:\d{2}(?::\d{2})?)(?![\d:])/g;
const ASKING =
  /\?|\b(?:anyone know|any ?one knows|what(?:'?s| is) (?:this|that|the)|track ?id|song name|track name|name of (?:the|this)|who is this|what song|what track)\b|^\s*(?:id|track)\b/i;
const LOVING =
  /\p{Extended_Pictographic}|\b(?:best|banger|bangers|goosebumps|chills|insane|peak|massive|epic|love|loved|favou?rite|drop|fire|tune|wow|perfect|incredible|amazing|crazy|sick|unreal|legendary|masterpiece|euphori\w*)\b|najlepsz|sztos|petard|ciary|kozak|mega/iu;

/** A comment that is itself a tracklist (many lines with times) says nothing about moments. */
function isTracklist(text: string): boolean {
  return text.split("\n").filter((line) => /\d{1,2}:\d{2}/.test(line)).length >= 5;
}

export function analyzeComments(
  comments: readonly { text: string }[],
  durationSeconds?: number | null,
): { moments: CommentMoment[]; answers: CommentAnswer[] } {
  const moments = new Map<number, CommentMoment>();
  const answers = new Map<string, CommentAnswer>();

  for (const comment of comments) {
    if (!comment.text || isTracklist(comment.text)) continue;
    const seenHere = new Set<string>();
    for (const line of comment.text.split("\n")) {
      for (const match of line.matchAll(TIME)) {
        const seconds = parseTimestamp(match[1] ?? "");
        if (seconds === null) continue;
        if (durationSeconds && seconds > durationSeconds) continue;
        const rest = line.replace(match[0], " ").trim();

        // "22:00 Artist - Title" / "22:00 is Artist - Title" (and not a question): an answer.
        if (!rest.includes("?")) {
          const named = rest
            .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "")
            .replace(
              /^(?:[-–—:=]\s*)?(?:(?:it|that|this)(?:'s| is)|is|track is|song is|that's)\s+/i,
              "",
            )
            .trim();
          const [row] = parseTracklistFromText(`${match[1]} ${named}`, {
            origin: "description",
            lenient: true,
          });
          if (row?.artist && row.title && row.identification !== "unidentified") {
            const key = `${Math.round(seconds / 15)}|${row.artist.toLowerCase()}|${row.title.toLowerCase()}`;
            if (seenHere.has(`a${key}`)) continue;
            seenHere.add(`a${key}`);
            const found = answers.get(key);
            if (found) found.mentions += 1;
            else
              answers.set(key, {
                seconds,
                artist: row.artist,
                title: row.title,
                version: row.version,
                mentions: 1,
              });
            continue;
          }
        }

        const kind = ASKING.test(rest) ? "asked" : "loved";
        // A bare time ("22:00") or praise counts as a moment people love.
        if (kind === "loved" && rest && !LOVING.test(rest) && rest.split(/\s+/).length > 12) {
          continue; // a long remark that merely mentions a time
        }
        if (seenHere.has(`${kind}${seconds}`)) continue;
        seenHere.add(`${kind}${seconds}`);
        const moment = moments.get(seconds) ?? { seconds, asked: 0, loved: 0 };
        moment[kind] += 1;
        moments.set(seconds, moment);
      }
    }
  }
  return {
    moments: [...moments.values()].sort((a, b) => a.seconds - b.seconds),
    answers: [...answers.values()].sort((a, b) => b.mentions - a.mentions || a.seconds - b.seconds),
  };
}

/** Which tracklist row a moment falls in: the last row starting at or before it. */
export function crowdByPosition(
  entries: readonly { position: number; startSeconds: number | null }[],
  moments: readonly CommentMoment[],
): Map<number, { asked: number; loved: number }> {
  const timed = entries
    .filter((e): e is { position: number; startSeconds: number } => e.startSeconds !== null)
    .sort((a, b) => a.startSeconds - b.startSeconds);
  const result = new Map<number, { asked: number; loved: number }>();
  if (timed.length === 0) return result;
  for (const moment of moments) {
    let row = timed[0]!;
    for (const entry of timed) {
      if (entry.startSeconds <= moment.seconds) row = entry;
      else break;
    }
    const counts = result.get(row.position) ?? { asked: 0, loved: 0 };
    counts.asked += moment.asked;
    counts.loved += moment.loved;
    result.set(row.position, counts);
  }
  return result;
}
