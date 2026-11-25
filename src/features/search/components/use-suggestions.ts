"use client";

import { useEffect, useState } from "react";
import { MIN_QUERY_LENGTH, type SearchKind } from "@/features/search/query";
import { normalizeName } from "@/lib/text/normalize";

export type Suggestion = { kind: SearchKind; href: string; title: string; subtitle: string | null };
export type SuggestionGroup = { kind: SearchKind; total: number; hits: Suggestion[] };

export type SuggestionState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; query: string; groups: SuggestionGroup[] };

export const SUGGEST_DEBOUNCE_MS = 250;

/**
 * Debounced suggestions from /api/search. Only the latest request counts: earlier ones are
 * aborted, so slow answers never overwrite newer ones.
 */
export function useSuggestions(value: string, enabled: boolean): SuggestionState {
  const [state, setState] = useState<SuggestionState>({ status: "idle" });
  const query = value.trim();
  const searchable = enabled && normalizeName(query).replace(/\s/g, "").length >= MIN_QUERY_LENGTH;

  useEffect(() => {
    if (!searchable) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setState({ status: "loading" });
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        const body = (await response.json()) as { groups?: SuggestionGroup[]; error?: string };
        if (!response.ok) {
          setState({ status: "error", message: body.error ?? "Search failed. Try again." });
          return;
        }
        setState({ status: "done", query, groups: body.groups ?? [] });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(error);
        setState({ status: "error", message: "Search failed. Check your connection." });
      }
    }, SUGGEST_DEBOUNCE_MS);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, searchable]);

  return searchable ? state : IDLE;
}

const IDLE: SuggestionState = { status: "idle" };
