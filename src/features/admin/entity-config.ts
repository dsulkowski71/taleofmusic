import { z } from "zod";

/**
 * Catalogue records an admin can edit, with their editable fields. Shared by the edit forms
 * (to preview changes) and the server (to validate them). Addresses (slugs) never change on
 * edit, so links keep working.
 */

export const ENTITY_KINDS = ["artist", "track", "festival", "edition", "event", "venue"] as const;
export type EntityKind = (typeof ENTITY_KINDS)[number];

export type FieldConfig = {
  name: string;
  label: string;
  type?: "text" | "date" | "number";
  hint?: string;
  maxLength?: number;
};

const optionalText = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`);
const requiredText = (max: number) => optionalText(max).min(1, "This can't be empty.");
const optionalDate = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v),
    "Use a date (YYYY-MM-DD) or leave it empty.",
  );
const country = z
  .string()
  .trim()
  .toUpperCase()
  .refine((v) => v === "" || /^[A-Z]{2}$/.test(v), "Use a two-letter country code, e.g. NL.");

export const entityConfig = {
  artist: {
    label: "Artist",
    plural: "Artists",
    fields: [
      { name: "name", label: "Name", maxLength: 200 },
      {
        name: "countryCode",
        label: "Country code (optional)",
        maxLength: 2,
        hint: "Only when confirmed.",
      },
    ],
    schema: z.object({ name: requiredText(200), countryCode: country }),
  },
  track: {
    label: "Track",
    plural: "Tracks",
    fields: [
      { name: "title", label: "Title", maxLength: 300 },
      { name: "version", label: "Version (optional)", maxLength: 200, hint: "e.g. Extended Mix" },
      { name: "labelName", label: "Label (optional)", maxLength: 200 },
      { name: "releaseYear", label: "Release year (optional)", type: "number" },
    ],
    schema: z.object({
      title: requiredText(300),
      version: optionalText(200),
      labelName: optionalText(200),
      releaseYear: z
        .string()
        .trim()
        .refine(
          (v) => v === "" || (/^\d{4}$/.test(v) && Number(v) >= 1900 && Number(v) <= 2100),
          "Use a year, e.g. 2024.",
        ),
    }),
  },
  festival: {
    label: "Festival",
    plural: "Festivals",
    fields: [{ name: "name", label: "Name", maxLength: 200 }],
    schema: z.object({ name: requiredText(200) }),
  },
  edition: {
    label: "Festival edition",
    plural: "Festival editions",
    fields: [
      { name: "label", label: "Edition label (optional)", maxLength: 120, hint: "e.g. Weekend 2" },
      {
        name: "startsOn",
        label: "First day (optional)",
        type: "date",
        hint: "Only confirmed dates.",
      },
      { name: "endsOn", label: "Last day (optional)", type: "date" },
    ],
    schema: z
      .object({ label: optionalText(120), startsOn: optionalDate, endsOn: optionalDate })
      .refine((v) => !v.startsOn || !v.endsOn || v.endsOn >= v.startsOn, {
        path: ["endsOn"],
        message: "The last day can't be before the first day.",
      }),
  },
  event: {
    label: "Event",
    plural: "Events",
    fields: [
      { name: "name", label: "Name", maxLength: 200 },
      { name: "startsOn", label: "Date (optional)", type: "date", hint: "Only a confirmed date." },
    ],
    schema: z.object({ name: requiredText(200), startsOn: optionalDate }),
  },
  venue: {
    label: "Venue",
    plural: "Venues",
    fields: [
      { name: "name", label: "Name", maxLength: 200 },
      { name: "city", label: "City (optional)", maxLength: 120 },
      { name: "countryCode", label: "Country code (optional)", maxLength: 2 },
    ],
    schema: z.object({ name: requiredText(200), city: optionalText(120), countryCode: country }),
  },
} satisfies Record<
  EntityKind,
  { label: string; plural: string; fields: FieldConfig[]; schema: z.ZodType }
>;

export type FieldChange = { field: string; label: string; from: string; to: string };

/** Lists what an edit changes, for the "review changes" step and the audit log. */
export function diffFields(
  kind: EntityKind,
  before: Record<string, string>,
  after: Record<string, string>,
): FieldChange[] {
  return entityConfig[kind].fields
    .map((field) => ({
      field: field.name,
      label: field.label.replace(/ \(optional\)$/, ""),
      from: (before[field.name] ?? "").trim(),
      to: (after[field.name] ?? "").trim(),
    }))
    .filter((change) => change.from !== change.to);
}

export const ENTITY_STATUS_FILTERS = ["all", "public", "draft", "merged"] as const;
export type EntityStatusFilter = (typeof ENTITY_STATUS_FILTERS)[number];
export const ADMIN_PAGE_SIZE = 50;
