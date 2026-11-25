import { z } from "zod";
import { setPlatforms, type SetPlatformId } from "@/features/dj-sets/platforms";
import { parseTimestamp } from "@/features/set-editor/timestamps";

export const MAX_ENTRIES = 300;
export const MAX_PERFORMERS = 10;

const optionalText = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`);

/**
 * One tracklist row in the editor. The editor can only mark rows as proposed or unidentified (ID):
 * confirming a track ("identified") happens later, by linking a verified track.
 */
export const entrySchema = z
  .object({
    timestamp: optionalText(10),
    artist: optionalText(300),
    title: optionalText(300),
    version: optionalText(200),
    isId: z.boolean(),
    /** Checked by an editor: artist and title are right → the row is linked to a track. */
    verified: z.boolean(),
    /** Line as found in the source, kept for review; empty for rows added by hand. */
    raw: optionalText(300),
  })
  .superRefine((entry, ctx) => {
    if (entry.timestamp && parseTimestamp(entry.timestamp) === null) {
      ctx.addIssue({
        code: "custom",
        path: ["timestamp"],
        message: "Use m:ss or h:mm:ss, e.g. 4:35 or 1:02:03.",
      });
    }
    if (entry.verified && (entry.isId || !entry.artist || !entry.title)) {
      ctx.addIssue({
        code: "custom",
        path: [entry.isId ? "verified" : !entry.artist ? "artist" : "title"],
        message: "A verified track needs an artist and a title, and can't be an ID.",
      });
    }
    // The artist may be empty (e.g. "Intro"); a row that isn't an ID needs at least a title.
    if (!entry.isId && !entry.title) {
      ctx.addIssue({
        code: "custom",
        path: ["title"],
        message: "Fill in the title, or mark the track as ID.",
      });
    }
  });

export type EditorEntry = z.infer<typeof entrySchema>;

const platformIds = Object.keys(setPlatforms) as [SetPlatformId, ...SetPlatformId[]];

/** Data of the platform upload, captured at import and stored as-is (never shown as the public name). */
export const sourceSchema = z.object({
  platform: z.enum(platformIds),
  externalId: z.string().trim().min(1).max(300),
  canonicalUrl: z.url({ protocol: /^https$/ }).max(2048),
  title: z.string().max(500).nullable(),
  description: z.string().max(20_000).nullable(),
  uploader: z.string().max(300).nullable(),
  durationSeconds: z
    .number()
    .int()
    .positive()
    .max(7 * 24 * 3600)
    .nullable(),
  uploadedAt: z.iso.datetime({ offset: true }).nullable().catch(null),
  thumbnailUrl: z
    .url({ protocol: /^https$/ })
    .max(2048)
    .nullable(),
});

export type EditorSource = z.infer<typeof sourceSchema>;

export const setFormSchema = z.object({
  displayTitle: z
    .string()
    .trim()
    .min(3, "Give the set a public name, e.g. “Artist – Event”.")
    .max(300, "Use at most 300 characters."),
  performers: z
    .string()
    .trim()
    .min(1, "Add at least one performer.")
    .max(1000)
    .refine(
      (value) => splitPerformers(value).length <= MAX_PERFORMERS,
      `Add at most ${MAX_PERFORMERS} performers.`,
    ),
  performedOn: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || isValidDate(value),
      "Use a real date (YYYY-MM-DD), or leave it empty if it isn't confirmed.",
    ),
  entries: z
    .array(entrySchema)
    .max(MAX_ENTRIES, `A tracklist can have at most ${MAX_ENTRIES} tracks.`),
});

export type SetFormValues = z.infer<typeof setFormSchema>;

/** Save payload: the form plus, for a new set, the imported source. */
export const saveSetSchema = z.object({
  setId: z.uuid().optional(),
  source: sourceSchema.optional(),
  form: setFormSchema,
});

export type SaveSetInput = z.infer<typeof saveSetSchema>;

/** "A, B b2b C" → ["A", "B", "C"]. Commas and " b2b " separate performers; "&" does not (duo names). */
export function splitPerformers(value: string): string[] {
  return value
    .split(/,|\s+b2b\s+/i)
    .map((name) => name.trim())
    .filter(Boolean);
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
