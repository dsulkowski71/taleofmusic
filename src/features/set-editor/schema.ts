import { GENRE_SLUGS, MAX_SET_GENRES } from "@/features/genres/genres";
import { z } from "zod";
import { PLAY_STYLES } from "@/features/dj-sets/play-styles";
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
    /**
     * Confirmed by the artist or label (official tracklist, label post). Only on a verified
     * row; never set by community votes. Optional so older callers keep working (false).
     */
    confirmed: z.boolean().optional(),
    /** How the DJ played it (mashup, edit…). Optional for older callers ("standard"). */
    playStyle: z.enum(PLAY_STYLES).optional(),
    /** Played together with the previous track ("w/"). */
    withPrevious: z.boolean().optional(),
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
    if (entry.confirmed && !entry.verified) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmed"],
        message: "Only a verified track can be confirmed by the artist or label.",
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

export const OCCASION_KINDS = ["none", "festival", "event"] as const;

/**
 * Where the set was played — only what the editor confirms. Nothing here is guessed from titles:
 * empty fields stay empty and the records get no date, place or stage that wasn't typed in.
 */
export const occasionSchema = z
  .object({
    kind: z.enum(OCCASION_KINDS),
    festival: optionalText(200),
    /** Year of the festival edition, e.g. 2025. */
    editionYear: optionalText(4),
    /** Only when a festival has several editions in one year, e.g. "Weekend 2". */
    editionLabel: optionalText(120),
    event: optionalText(200),
    stage: optionalText(160),
    venue: optionalText(200),
    city: optionalText(120),
    /** ISO 3166-1 alpha-2, e.g. NL. */
    country: optionalText(2),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "festival") {
      if (!value.festival) {
        ctx.addIssue({ code: "custom", path: ["festival"], message: "Fill in the festival name." });
      }
      const year = Number(value.editionYear);
      if (!/^\d{4}$/.test(value.editionYear) || year < 1950 || year > 2100) {
        ctx.addIssue({
          code: "custom",
          path: ["editionYear"],
          message: "Fill in the year of the edition, e.g. 2025.",
        });
      }
    }
    if (value.kind === "event" && !value.event) {
      ctx.addIssue({ code: "custom", path: ["event"], message: "Fill in the event name." });
    }
    if (value.kind === "none" && value.stage) {
      ctx.addIssue({
        code: "custom",
        path: ["stage"],
        message: "A stage belongs to a festival or an event — choose one first.",
      });
    }
    if (!value.venue && (value.city || value.country)) {
      ctx.addIssue({
        code: "custom",
        path: ["venue"],
        message: "Fill in the venue name, or leave the city and country empty.",
      });
    }
    if (value.country && !/^[A-Za-z]{2}$/.test(value.country)) {
      ctx.addIssue({
        code: "custom",
        path: ["country"],
        message: "Use a two-letter country code, e.g. NL or PL.",
      });
    }
  });

export type OccasionValues = z.infer<typeof occasionSchema>;

export const emptyOccasion: OccasionValues = {
  kind: "none",
  festival: "",
  editionYear: "",
  editionLabel: "",
  event: "",
  stage: "",
  venue: "",
  city: "",
  country: "",
};

export const setFormSchema = z
  .object({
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
    /** Optional for older callers; the editor always sends it. Missing = not linked to any occasion. */
    occasion: occasionSchema.optional(),
    /** Up to three; missing (older callers) = keep the set's current genres. */
    genres: z
      .array(z.enum(GENRE_SLUGS))
      .max(MAX_SET_GENRES, `Pick at most ${MAX_SET_GENRES} genres.`)
      .optional(),
    entries: z
      .array(entrySchema)
      .max(MAX_ENTRIES, `A tracklist can have at most ${MAX_ENTRIES} tracks.`),
  })
  .superRefine((form, ctx) => {
    if (form.entries[0]?.withPrevious) {
      ctx.addIssue({
        code: "custom",
        path: ["entries", 0, "withPrevious"],
        message: "The first track can't be played together with a previous one.",
      });
    }
    // A festival edition's year must agree with a confirmed performance date.
    const occasion = form.occasion;
    if (occasion?.kind === "festival" && form.performedOn && occasion.editionYear) {
      if (form.performedOn.slice(0, 4) !== occasion.editionYear) {
        ctx.addIssue({
          code: "custom",
          path: ["occasion", "editionYear"],
          message: "The edition year doesn't match the date the set was played.",
        });
      }
    }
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
    .map((name) => cleanPerformer(name))
    .filter((name): name is string => Boolean(name));
}

/**
 * A performer name as read from a set title, without what isn't the artist:
 * "Team Green: Atmozfears" → "Atmozfears", "Ran-D pres. Resonance" → "Ran-D",
 * "takeover Paul Denton" → "Paul Denton", "Nicky Romero PRR715" → "Nicky Romero",
 * "Armin van Buuren #1200" → "Armin van Buuren". An event or show name ("Loudness 2026",
 * "New Year's Rehab 2026") is not a performer: null.
 */
export function cleanPerformer(raw: string): string | null {
  let name = raw.replace(/\s+/g, " ").trim();
  // "Team Green: Atmozfears", "Guest: Someone"
  const colon = /^([^:]{1,30}):\s*(.+)$/.exec(name);
  if (
    colon &&
    colon[1]!.split(" ").length <= 3 &&
    /\p{L}/u.test(colon[1]!) &&
    /\p{L}/u.test(colon[2]!)
  )
    name = colon[2]!;
  // "Ran-D pres. Resonance", "Armin van Buuren presents A State Of Trance"
  name = name.replace(/\s+(?:pres\.?|presents|present)\s+.+$/i, "");
  // "takeover Paul Denton", "guest mix by …"
  name = name.replace(/^(?:takeover|guest\s*mix(?:\s+by)?|mixed\s+by|hosted\s+by|by)\s+/i, "");
  name = name.replace(/\s+(?:takeover|guest\s*mix)$/i, "");
  // Episode codes and numbers: "PRR715", "ASOT 1200", "#715", "Ep. 12", "Episode 340"
  name = name
    .replace(/\s+(?:#\s?\d{1,5}|(?:ep\.?|episode)\s*\d{1,5})$/i, "")
    .replace(/\s+[A-Z]{2,6}\d{2,5}$/, "")
    // "Mathame WE1", "Martin Garrix W2", "… Weekend 2", "… Day 3": which weekend or day.
    .replace(/\s+(?:WE|W)\s?\d$/, "")
    .replace(/\s+(?:weekend|day)\s+\d$/i, "")
    .trim();
  if (!name) return null;
  // Ends with a year: an event or a show edition, not an artist.
  if (/\b(?:19|20)\d{2}$/.test(name)) return null;
  return name;
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
