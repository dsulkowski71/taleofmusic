import { z } from "zod";
import { normalizeName } from "@/lib/text/normalize";

/**
 * Search parameters and limits. Every query is normalised the same way as stored names
 * (case, diacritics, punctuation), split into at most a few words, and paged.
 */

export const SEARCH_KINDS = ["set", "artist", "track", "festival", "event", "venue"] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 100;
export const MAX_QUERY_WORDS = 6;
export const PAGE_SIZE = 20;
export const MAX_PAGE = 25;
/** Results per kind in the grouped "All" view and in suggestions. */
export const GROUP_LIMIT = 5;
export const SUGGESTION_LIMIT = 3;
/** Totals are counted only up to this number ("1000+"). */
export const COUNT_CAP = 1000;

export const SET_SORTS = ["relevance", "newest", "oldest"] as const;
export type SetSort = (typeof SET_SORTS)[number];
export const SET_PLAYED_AT = ["any", "festival", "event"] as const;
export type SetPlayedAt = (typeof SET_PLAYED_AT)[number];

export const kindLabels: Record<SearchKind, { one: string; many: string }> = {
  set: { one: "DJ set", many: "DJ sets" },
  artist: { one: "Artist", many: "Artists" },
  track: { one: "Track", many: "Tracks" },
  festival: { one: "Festival", many: "Festivals" },
  event: { one: "Event", many: "Events" },
  venue: { one: "Venue", many: "Venues" },
};

export type ParsedQuery = {
  /** What the user typed, trimmed (for display). */
  display: string;
  /** Normalised form, e.g. "amelie lens". */
  normalized: string;
  /** Distinct words, longest first, at most MAX_QUERY_WORDS. */
  words: string[];
};

/** Returns null when the query is too short to search (after normalisation). */
export function parseQuery(raw: string): ParsedQuery | null {
  const display = raw.trim().slice(0, MAX_QUERY_LENGTH);
  const normalized = normalizeName(display);
  if (normalized.replace(/\s/g, "").length < MIN_QUERY_LENGTH) return null;
  const words = [...new Set(normalized.split(" "))]
    .sort((a, b) => b.length - a.length)
    .slice(0, MAX_QUERY_WORDS);
  return { display, normalized, words };
}

const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);

/** URL parameters of /search and /api/search. Invalid values fall back to defaults. */
export const searchParamsSchema = z.object({
  q: z.preprocess(first, z.string().max(2048).catch("").default("")),
  type: z.preprocess(
    first,
    z
      .enum(["all", ...SEARCH_KINDS])
      .catch("all")
      .default("all"),
  ),
  page: z.preprocess(first, z.coerce.number().int().min(1).max(MAX_PAGE).catch(1).default(1)),
  sort: z.preprocess(first, z.enum(SET_SORTS).catch("relevance").default("relevance")),
  year: z.preprocess(
    first,
    z.coerce.number().int().min(1950).max(2100).optional().catch(undefined),
  ),
  at: z.preprocess(first, z.enum(SET_PLAYED_AT).catch("any").default("any")),
});

export type SearchParams = z.infer<typeof searchParamsSchema>;

/** Builds a /search URL, leaving out defaults so links stay short and canonical. */
export function searchHref(params: Partial<SearchParams> & { q: string }): string {
  const query = new URLSearchParams({ q: params.q });
  if (params.type && params.type !== "all") query.set("type", params.type);
  if (params.page && params.page > 1) query.set("page", String(params.page));
  if (params.type === "set") {
    if (params.sort && params.sort !== "relevance") query.set("sort", params.sort);
    if (params.year) query.set("year", String(params.year));
    if (params.at && params.at !== "any") query.set("at", params.at);
  }
  return `/search?${query.toString()}`;
}
