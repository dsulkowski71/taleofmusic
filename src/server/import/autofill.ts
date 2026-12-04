import { isNull, eq } from "drizzle-orm";
import { detectSetDetails, type DetectedDetails } from "@/features/set-editor/detect";
import { parseTracklistFromText } from "@/features/set-editor/tracklist-parser";
import { entities, festivals } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import type { ImportPreview } from "@/server/import/import-service";

export type AutofilledPreview = ImportPreview & { detected: DetectedDetails };

/** First https link in pasted text, and the text around it. */
export function splitPastedInput(input: string): { url: string | null; text: string } {
  const match = input.match(/https?:\/\/[^\s<>"')\]]+/i);
  if (!match) return { url: null, text: input.trim() };
  return { url: match[0], text: input.replace(match[0], " ").trim() };
}

/** First line of pasted text that is not a tracklist row — usually the set's title. */
function titleLine(text: string): string | null {
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (
      parseTracklistFromText(`${trimmed}\n${trimmed}`).length > 0 &&
      /^\d|\[?\d+:\d{2}/.test(trimmed)
    ) {
      continue;
    }
    if (/^(tracklist|track list|setlist)\s*:?$/i.test(trimmed)) continue;
    return trimmed.slice(0, 300);
  }
  return null;
}

async function catalogueFestivals(db: DbExecutor): Promise<string[]> {
  const rows = await db
    .select({ name: festivals.name })
    .from(festivals)
    .innerJoin(entities, eq(entities.id, festivals.id))
    .where(isNull(entities.mergedIntoId))
    .limit(5000);
  return rows.map((r) => r.name);
}

/**
 * Pre-fills the editor from everything the source and the pasted text say: performers, public
 * name, date, festival or event, stage, venue and the tracklist. All of it stays a suggestion
 * until the editor saves; nothing is published automatically.
 */
export async function autofillPreview(
  db: DbExecutor | null,
  preview: ImportPreview,
  pastedText: string,
  options: { channelArtist?: string | null; channelFestival?: string | null } = {},
): Promise<AutofilledPreview> {
  let result: ImportPreview = preview;
  const pastedTracks = parseTracklistFromText(pastedText, { origin: "description" });
  // A tracklist pasted by the editor wins over what the platform suggested.
  if (pastedTracks.length >= 2 && pastedTracks.length >= preview.proposals.length) {
    result = {
      ...preview,
      proposals: pastedTracks,
      proposalOrigin: "pasted",
      proposalAuthor: null,
    };
  }
  const pastedTitle = pastedText ? titleLine(pastedText) : null;
  const detected = detectSetDetails({
    title: pastedTitle ?? preview.source.title,
    description: [pastedText, preview.source.description].filter(Boolean).join("\n"),
    knownFestivals: [
      ...(options.channelFestival ? [options.channelFestival] : []),
      ...(db ? await catalogueFestivals(db) : []),
    ],
    recordedOn: preview.source.recordedOn ?? null,
    channelArtist: options.channelArtist ?? null,
  });
  return { ...result, detected };
}

/**
 * Name and tracklist pasted without any link: the same reading as for a link (performers,
 * festival, date, genres, tracks), only from the text. Null when there is no name or tracklist.
 */
export async function autofillFromText(
  db: DbExecutor | null,
  pastedText: string,
): Promise<{
  detected: DetectedDetails;
  title: string;
  proposals: ReturnType<typeof parseTracklistFromText>;
} | null> {
  const proposals = parseTracklistFromText(pastedText, { origin: "description" });
  const title = titleLine(pastedText);
  if (!title || proposals.length < 2) return null;
  const detected = detectSetDetails({
    title,
    description: pastedText,
    knownFestivals: db ? await catalogueFestivals(db) : [],
    recordedOn: null,
    channelArtist: null,
  });
  return { detected, title, proposals };
}
