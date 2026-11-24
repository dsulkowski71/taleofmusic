import { z } from "zod";
import { looksLikeUrl, parseSetUrl, type SetUrlResult } from "@/features/dj-sets/platforms";

export const SEARCH_MAX_LENGTH = 200;
export const URL_MAX_LENGTH = 2048;

const urlErrorMessages: Record<Extract<SetUrlResult, { ok: false }>["reason"], string> = {
  invalid_url: "That link doesn't look complete. Copy it again from the address bar.",
  unsupported_platform: "Only YouTube, SoundCloud and Mixcloud links can be added.",
  not_a_set_page: "Paste the link to a single set, not a profile or home page.",
};

export type OmniboxIntent = { kind: "search"; query: string } | { kind: "add-set"; url: string };

/**
 * One input, two actions: free text searches the catalogue, a pasted link adds a DJ set.
 * Validated in the browser for instant feedback and again on the server.
 */
export const omniboxSchema = z.object({
  q: z
    .string()
    .trim()
    .min(1, "Type an artist, set or track — or paste a link to a set.")
    .max(URL_MAX_LENGTH, "That's too long to be a search or a link.")
    .superRefine((value, ctx) => {
      if (looksLikeUrl(value)) {
        const result = parseSetUrl(value);
        if (!result.ok) ctx.addIssue({ code: "custom", message: urlErrorMessages[result.reason] });
        return;
      }
      if (value.length > SEARCH_MAX_LENGTH) {
        ctx.addIssue({
          code: "custom",
          message: `Searches can be up to ${SEARCH_MAX_LENGTH} characters.`,
        });
      }
    }),
});

export type OmniboxValues = z.infer<typeof omniboxSchema>;

/** Decides what a valid omnibox value means. Call only after validation passed. */
export function resolveOmniboxIntent(value: string): OmniboxIntent {
  const trimmed = value.trim();
  if (looksLikeUrl(trimmed)) {
    const result = parseSetUrl(trimmed);
    if (result.ok) return { kind: "add-set", url: result.url };
  }
  return { kind: "search", query: trimmed };
}
