/**
 * Visibility, indexing and SEO text for festival, festival edition and event pages. Pure functions.
 * These pages exist because of published sets; they are never public on their own, and a page
 * with a single set is too thin to index.
 */

export type OccasionStats = {
  isMerged: boolean;
  /** Published sets linked to the page (for a festival: across all its editions). */
  publishedSets: number;
  /** Of those, sets whose own page is indexable. */
  indexableSets: number;
};

/** Two published sets, one indexed (unlimited indexing in Dec 2026 cut Google traffic). */
export const MIN_SETS_FOR_OCCASION_INDEXING = 2;

export function evaluateOccasionPage(stats: OccasionStats): {
  visibility: "published" | "draft";
  indexable: boolean;
  reasons: string[];
} {
  const visible = !stats.isMerged && stats.publishedSets > 0;
  const reasons: string[] = [];
  if (stats.isMerged) reasons.push("Merged into another record (duplicate).");
  if (!visible && !stats.isMerged) reasons.push("No published set yet.");
  if (visible && stats.publishedSets < MIN_SETS_FOR_OCCASION_INDEXING) {
    reasons.push(`Thin page: needs at least ${MIN_SETS_FOR_OCCASION_INDEXING} published sets.`);
  }
  if (visible && stats.indexableSets === 0) {
    reasons.push("None of its sets is indexed yet.");
  }
  return {
    visibility: visible ? "published" : "draft",
    indexable: visible && reasons.length === 0,
    reasons,
  };
}

/** "Tomorrowland 2025" or "Tomorrowland 2025 Weekend 2". */
export function editionName(festival: string, year: number, label: string | null): string {
  return [festival, String(year), label].filter(Boolean).join(" ");
}

/** Slug of an edition within its festival: "2025" or "2025-weekend-2". */
export function editionSlugBase(
  year: number,
  label: string | null,
  slugify: (v: string) => string,
) {
  return label ? slugify(`${year} ${label}`) : String(year);
}

export function festivalSeoTitle(name: string): string {
  return `${name} DJ Sets & Tracklists`;
}

export function editionSeoTitle(name: string): string {
  return `${name} DJ Sets & Tracklists`;
}

export function eventSeoTitle(name: string, date: string | null): string {
  return date ? `${name} ${date.slice(0, 4)} DJ Sets & Tracklists` : `${name} DJ Sets & Tracklists`;
}

export function occasionDescription(input: { name: string; sets: number; extra?: string }): string {
  const sets = input.sets === 1 ? "1 DJ set" : `${input.sets} DJ sets`;
  const extra = input.extra ? ` ${input.extra}` : "";
  return `${input.name}: ${sets} with tracklists.${extra}`.slice(0, 160);
}

/** "Amsterdam, NL" — only the parts that are known. */
export function placeLabel(
  venue: { name: string; city: string | null; countryCode: string | null } | null,
) {
  if (!venue) return null;
  const where = [venue.city, venue.countryCode].filter(Boolean).join(", ");
  return where ? `${venue.name}, ${where}` : venue.name;
}
