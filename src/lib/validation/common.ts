import { z } from "zod";

/** Shared Zod schemas reused by future modules (DJ sets, artists, events, submissions...). */

/** URL slug: lowercase letters, digits and single hyphens, e.g. "amelie-lens-awakenings-2025". */
export const slugSchema = z
  .string()
  .trim()
  .min(1, "Slug is required.")
  .max(160, "Slug is too long.")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens only.");

/** Addresses used by fixed pages (e.g. /sets/new) — never used as record slugs. */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  "new",
  "edit",
  "admin",
  "search",
  "api",
]);

/** Page number from a query string (?page=2). Invalid or missing values fall back to 1. */
export const pageNumberSchema = z.coerce.number().int().min(1).max(10_000).catch(1);

/** Free-text search query from a query string. */
export const searchQuerySchema = z.string().trim().max(200).default("");

/** Converts arbitrary text (artist or event names) into a URL slug. */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 160)
    .replace(/-+$/g, "");
}
