import { normalizeName } from "../../lib/text/normalize";

/** An existing entity the incoming name may refer to. */
export type ResolutionCandidate = {
  id: string;
  name: string;
  aliases?: readonly string[];
};

export type ReviewSuggestion = {
  id: string;
  /** Similarity 0–1 (rounded to 3 decimals). */
  score: number;
  reason: "exact_name" | "exact_alias" | "similar_name" | "similar_alias";
  matchedText: string;
};

/**
 * - `link`: exactly one existing entity has this exact (normalised) name or alias — safe to link.
 * - `review`: ambiguous or only similar — a person must decide (stored as match_candidates).
 * - `new`: nothing close — create a new entity.
 *
 * Resolution never merges anything; merging is a separate, recorded decision.
 */
export type ResolutionResult =
  | { decision: "link"; entityId: string; via: "name" | "alias" }
  | { decision: "review"; suggestions: ReviewSuggestion[] }
  | { decision: "new" };

export const DEFAULT_REVIEW_THRESHOLD = 0.8;
const MAX_SUGGESTIONS = 5;

function bigrams(value: string): Map<string, number> {
  const compact = value.replace(/\s+/g, "");
  const result = new Map<string, number>();
  for (let i = 0; i < compact.length - 1; i += 1) {
    const pair = compact.slice(i, i + 2);
    result.set(pair, (result.get(pair) ?? 0) + 1);
  }
  return result;
}

/** Sørensen–Dice similarity of two normalised strings (0–1). */
export function nameSimilarity(a: string, b: string): number {
  const left = normalizeName(a);
  const right = normalizeName(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const leftPairs = bigrams(left);
  const rightPairs = bigrams(right);
  let leftTotal = 0;
  let rightTotal = 0;
  let overlap = 0;
  for (const count of leftPairs.values()) leftTotal += count;
  for (const [pair, count] of rightPairs) {
    rightTotal += count;
    overlap += Math.min(count, leftPairs.get(pair) ?? 0);
  }
  if (leftTotal + rightTotal === 0) return 0;
  return (2 * overlap) / (leftTotal + rightTotal);
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Decides whether `incomingName` refers to an existing entity. Pure function — no database access. */
export function resolveEntity(
  incomingName: string,
  candidates: readonly ResolutionCandidate[],
  options: { reviewThreshold?: number } = {},
): ResolutionResult {
  const threshold = options.reviewThreshold ?? DEFAULT_REVIEW_THRESHOLD;
  const incoming = normalizeName(incomingName);
  if (!incoming) return { decision: "new" };

  const exact: ReviewSuggestion[] = [];
  const similar: ReviewSuggestion[] = [];

  for (const candidate of candidates) {
    if (normalizeName(candidate.name) === incoming) {
      exact.push({ id: candidate.id, score: 1, reason: "exact_name", matchedText: candidate.name });
      continue;
    }
    const alias = candidate.aliases?.find((value) => normalizeName(value) === incoming);
    if (alias) {
      exact.push({ id: candidate.id, score: 1, reason: "exact_alias", matchedText: alias });
      continue;
    }

    let best: ReviewSuggestion | null = null;
    const texts = [
      { text: candidate.name, reason: "similar_name" as const },
      ...(candidate.aliases ?? []).map((text) => ({ text, reason: "similar_alias" as const })),
    ];
    for (const { text, reason } of texts) {
      const score = round(nameSimilarity(incoming, text));
      if (score >= threshold && (!best || score > best.score)) {
        best = { id: candidate.id, score, reason, matchedText: text };
      }
    }
    if (best) similar.push(best);
  }

  const [onlyExact] = exact;
  if (exact.length === 1 && onlyExact) {
    return {
      decision: "link",
      entityId: onlyExact.id,
      via: onlyExact.reason === "exact_name" ? "name" : "alias",
    };
  }

  const suggestions = [...exact, ...similar.sort((a, b) => b.score - a.score)].slice(
    0,
    MAX_SUGGESTIONS,
  );
  return suggestions.length > 0 ? { decision: "review", suggestions } : { decision: "new" };
}
