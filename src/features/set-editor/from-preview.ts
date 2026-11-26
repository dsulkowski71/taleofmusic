import { proposalsToEntries } from "@/features/set-editor/proposals";
import { entrySchema, type EditorSource, type SetFormValues } from "@/features/set-editor/schema";
import type { AutofilledPreview } from "@/server/import/autofill";

/** "cybermauz-in-the-mix-514" → "Cybermauz In The Mix 514" (only when nothing better is known). */
function words(slug: string): string {
  return slug
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

/** Last meaningful path parts of the link: [uploader, upload]. */
function linkParts(url: string): [string, string] {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    return [parts[0] ?? "", parts.at(-1) ?? ""];
  } catch {
    return ["", ""];
  }
}

/**
 * Import preview → editor values. Everything is a suggestion for an editor to check.
 * When the page couldn't be read, the public name and performer fall back to the uploader
 * and the link's own words, so a member's suggestion can still be saved as a draft.
 */
export function previewToEditor(preview: AutofilledPreview): {
  source: EditorSource;
  form: SetFormValues;
} {
  const {
    platformTracklist: _tracklist,
    uploaderId: _uploaderId,
    recordedOn: _recordedOn,
    ...source
  } = preview.source;
  const { detected } = preview;
  const [uploaderSlug, uploadSlug] = linkParts(source.canonicalUrl);
  const displayTitle =
    detected.displayTitle || source.title || words(uploadSlug) || source.canonicalUrl;
  const performers = detected.performers || source.uploader || words(uploaderSlug);
  return {
    source,
    form: {
      displayTitle: displayTitle.slice(0, 300),
      performers: performers.slice(0, 1000),
      performedOn: detected.performedOn,
      occasion: detected.occasion,
      genres: detected.genres,
      // Rows that wouldn't pass the editor's checks are left for the editor to add by hand.
      entries: proposalsToEntries(preview.proposals).filter(
        (e) => entrySchema.safeParse(e).success,
      ),
    },
  };
}
