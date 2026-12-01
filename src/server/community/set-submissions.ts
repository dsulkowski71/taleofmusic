import { and, count, eq, gt, inArray, or, sql } from "drizzle-orm";
import { previewToEditor } from "@/features/set-editor/from-preview";
import { proposalsToEntries } from "@/features/set-editor/proposals";
import { entrySchema, setFormSchema } from "@/features/set-editor/schema";
import { djSets, setSources, setSubmissions, users } from "@/server/db/schema";
import type { Database } from "@/server/db/client";
import { autofillFromText, autofillPreview, splitPastedInput } from "@/server/import/autofill";
import { importFromUrl } from "@/server/import/import-service";
import { saveSet } from "@/server/sets/set-service";

export const SETS_PER_HOUR = 10;

export type SetSubmissionResult =
  | {
      ok: true;
      setId: string;
      summary: { title: string; performers: string; tracks: number; found: string[] };
    }
  | { ok: false; message: string; existingSlug?: string | null };

/**
 * Anyone adds a set from a link (with or without an account) (plus optional pasted text): the details are read and filled
 * in exactly like in the editor, and the set is saved as a DRAFT for an editor to check and
 * publish. Nothing a member sends is published directly.
 */
export async function submitSetFromLink(
  db: Database,
  /** null: a visitor without an account (limited per network by the caller). */
  user: { id: string } | null,
  pasted: string,
  deps: { fetchEnabled: boolean; youtubeApiKey?: string },
): Promise<SetSubmissionResult> {
  const { url, text } = splitPastedInput(pasted.slice(0, 50_000));

  const [recent] = user
    ? await db
        .select({ n: count() })
        .from(setSubmissions)
        .where(
          and(
            eq(setSubmissions.userId, user.id),
            gt(setSubmissions.createdAt, sql`now() - interval '1 hour'`),
          ),
        )
    : [{ n: 0 }];
  if ((recent?.n ?? 0) >= SETS_PER_HOUR) {
    return { ok: false, message: "You've added a lot of sets in the last hour. Try again later." };
  }

  if (!url) return submitSetFromText(db, user, text);

  const outcome = await importFromUrl(url, deps);
  if (!outcome.ok) return outcome;
  const preview = await autofillPreview(db, outcome.preview, text);
  const { source, form } = previewToEditor(preview);

  // Already in the catalogue: point to it instead of making a duplicate.
  const [existing] = await db
    .select({ slug: djSets.slug, visibility: djSets.visibility })
    .from(setSources)
    .innerJoin(djSets, eq(djSets.id, setSources.djSetId))
    .where(
      or(
        and(eq(setSources.platform, source.platform), eq(setSources.externalId, source.externalId)),
        eq(setSources.url, source.canonicalUrl),
      ),
    )
    .limit(1);
  if (existing) {
    return {
      ok: false,
      message:
        existing.visibility === "published"
          ? "This set is already on the site."
          : "Someone already added this set — an editor is checking it.",
      existingSlug: existing.visibility === "published" ? existing.slug : null,
    };
  }

  const checked = setFormSchema.safeParse(form);
  if (!checked.success) {
    return {
      ok: false,
      message:
        "We couldn't read enough about this set. Try pasting its title and tracklist with the link.",
    };
  }
  const saved = await saveSet(db, { form: checked.data, source });
  if (!saved.ok) return { ok: false, message: saved.message ?? "The set couldn't be saved." };
  await db
    .insert(setSubmissions)
    .values({ djSetId: saved.setId, userId: user?.id ?? null })
    .onConflictDoNothing();
  return {
    ok: true,
    setId: saved.setId,
    summary: {
      title: checked.data.displayTitle,
      performers: checked.data.performers,
      tracks: checked.data.entries.length,
      found: preview.detected.found,
    },
  };
}

/** A set with no recording to link: its name on the first line, then the tracklist. */
async function submitSetFromText(
  db: Database,
  user: { id: string } | null,
  text: string,
): Promise<SetSubmissionResult> {
  const read = await autofillFromText(db, text);
  if (!read) {
    return {
      ok: false,
      message:
        "Paste a link to the set, or the set's name on the first line and its tracklist below.",
    };
  }
  const { detected, title, proposals } = read;
  const form = {
    displayTitle: (detected.displayTitle || title).slice(0, 300),
    performers: detected.performers.slice(0, 1000),
    performedOn: detected.performedOn,
    occasion: detected.occasion,
    genres: detected.genres,
    entries: proposalsToEntries(proposals).filter((e) => entrySchema.safeParse(e).success),
  };
  const checked = setFormSchema.safeParse(form);
  if (!checked.success) {
    return {
      ok: false,
      message: form.performers
        ? "We couldn't read this set. Check the name and the tracklist."
        : "Write who played in the set's name, e.g. “Artist @ Festival 2025”.",
    };
  }
  const saved = await saveSet(db, { form: checked.data, withoutSource: true });
  if (!saved.ok) {
    if ("existingSetId" in saved && saved.existingSetId) {
      const [existing] = await db
        .select({ slug: djSets.slug, visibility: djSets.visibility })
        .from(djSets)
        .where(eq(djSets.id, saved.existingSetId));
      return {
        ok: false,
        message:
          existing?.visibility === "published"
            ? "This set is already on the site."
            : "Someone already added this set — an editor is checking it.",
        existingSlug: existing?.visibility === "published" ? existing.slug : null,
      };
    }
    return { ok: false, message: saved.message ?? "The set couldn't be saved." };
  }
  await db
    .insert(setSubmissions)
    .values({ djSetId: saved.setId, userId: user?.id ?? null })
    .onConflictDoNothing();
  return {
    ok: true,
    setId: saved.setId,
    summary: {
      title: checked.data.displayTitle,
      performers: checked.data.performers,
      tracks: checked.data.entries.length,
      found: detected.found,
    },
  };
}

/** Who suggested each of these sets (for the editor's list). */
export async function submittersOf(db: Database, setIds: string[]) {
  if (setIds.length === 0) return new Map<string, string>();
  const rows = await db
    .select({ id: setSubmissions.djSetId, name: users.displayName })
    .from(setSubmissions)
    .leftJoin(users, eq(users.id, setSubmissions.userId))
    .where(inArray(setSubmissions.djSetId, setIds));
  return new Map(rows.map((r) => [r.id, r.name ?? "a deleted account"]));
}
