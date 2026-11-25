"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { isDatabaseConfigured, serverEnv } from "@/config/env.server";
import { saveSetSchema, type SaveSetInput } from "@/features/set-editor/schema";
import { isAppError, toAppError } from "@/lib/errors";
import { requireAdmin } from "@/server/admin/require-admin";
import { addArtistAlias, removeArtistAlias } from "@/server/catalog/artists";
import { acceptReview, rejectReview } from "@/server/catalog/review";
import { getDb } from "@/server/db/client";
import { sessions, users } from "@/server/db/schema";
import {
  autofillPreview,
  splitPastedInput,
  type AutofilledPreview,
} from "@/server/import/autofill";
import { importFromUrl, type ImportOutcome } from "@/server/import/import-service";
import { purgeExpiredYoutubeData } from "@/server/maintenance/platform-data";
import { closeReport } from "@/server/community/reports";
import { changeSetSlug } from "@/server/sets/public-sets";
import { publishSet, saveSet, unpublishSet, type SaveResult } from "@/server/sets/set-service";

/** Messages shown to the editor never include technical details. */
function failure(error: unknown): { ok: false; message: string } {
  const appError = toAppError(error);
  if (!isAppError(error)) console.error("[admin action]", error);
  return { ok: false, message: appError.message };
}

/**
 * Accepts a link, or pasted text that contains the link (title, description, tracklist…).
 * Returns the import preview with every detail that could be read pre-filled for checking.
 */
export async function previewImportAction(
  pasted: string,
): Promise<{ ok: true; preview: AutofilledPreview } | { ok: false; message: string }> {
  try {
    await requireAdmin();
    const input = z.string().max(50_000).parse(pasted);
    const { url, text } = splitPastedInput(input);
    if (!url) {
      return {
        ok: false,
        message:
          "Add the link to the set (YouTube, SoundCloud or Mixcloud) — the rest is filled in from it.",
      };
    }
    const outcome: ImportOutcome = await importFromUrl(url, {
      fetchEnabled: serverEnv.SET_IMPORT_FETCH_ENABLED,
      youtubeApiKey: serverEnv.YOUTUBE_API_KEY,
    });
    if (!outcome.ok) return outcome;
    const db = isDatabaseConfigured() ? getDb() : null;
    // Housekeeping on the way: drop YouTube texts older than the API policy allows.
    if (db) await purgeExpiredYoutubeData(db).catch((error: unknown) => console.error(error));
    return { ok: true, preview: await autofillPreview(db, outcome.preview, text) };
  } catch (error) {
    return failure(error);
  }
}

export async function saveSetAction(input: SaveSetInput): Promise<SaveResult> {
  try {
    await requireAdmin();
    const parsed = saveSetSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: "Some fields need attention. Check the highlighted fields." };
    }
    const result = await saveSet(getDb(), parsed.data);
    if (result.ok) revalidatePath("/admin/sets");
    return result;
  } catch (error) {
    return failure(error);
  }
}

const setIdSchema = z.uuid();

export async function publishSetAction(setId: string): Promise<{ ok: boolean; message?: string }> {
  try {
    await requireAdmin();
    const result = await publishSet(getDb(), setIdSchema.parse(setId));
    revalidatePath("/admin/sets");
    return result;
  } catch (error) {
    return failure(error);
  }
}

export async function unpublishSetAction(
  setId: string,
): Promise<{ ok: boolean; message?: string }> {
  try {
    await requireAdmin();
    await unpublishSet(getDb(), setIdSchema.parse(setId));
    revalidatePath("/admin/sets");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

export async function changeSlugAction(
  setId: string,
  slug: string,
): Promise<{ ok: true; slug: string } | { ok: false; message: string }> {
  try {
    await requireAdmin();
    const id = setIdSchema.parse(setId);
    const input = z.string().max(200).parse(slug);
    const db = getDb();
    const result = await db.transaction((tx) => changeSetSlug(tx, id, input));
    if (result.ok) revalidatePath("/admin/sets");
    return result;
  } catch (error) {
    return failure(error);
  }
}

type ActionResult = { ok: boolean; message?: string };
const uuid = z.uuid();

export async function addArtistAliasAction(artistId: string, name: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    const id = uuid.parse(artistId);
    const alias = z.string().max(200).parse(name);
    const result = await getDb().transaction((tx) => addArtistAlias(tx, id, alias));
    if (result.ok) revalidatePath(`/admin/artists/${id}`);
    return result;
  } catch (error) {
    return failure(error);
  }
}

export async function removeArtistAliasAction(
  artistId: string,
  aliasId: string,
): Promise<ActionResult> {
  try {
    await requireAdmin();
    const id = uuid.parse(artistId);
    await removeArtistAlias(getDb(), id, uuid.parse(aliasId));
    revalidatePath(`/admin/artists/${id}`);
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

/** "Same record" in the review queue: merges the newer record into the existing one. */
export async function acceptReviewAction(candidateId: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    const id = uuid.parse(candidateId);
    const result = await getDb().transaction((tx) => acceptReview(tx, id));
    revalidatePath("/admin/review");
    return result;
  } catch (error) {
    return failure(error);
  }
}

/** "Different records" in the review queue: nothing is merged. */
export async function rejectReviewAction(candidateId: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    await rejectReview(getDb(), uuid.parse(candidateId));
    revalidatePath("/admin/review");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

/** Roles and blocking of community accounts (editor password only). */
export async function setUserAccessAction(
  userId: string,
  change: { role?: "user" | "moderator" | "admin"; status?: "active" | "banned" },
): Promise<{ ok: boolean; message?: string }> {
  try {
    await requireAdmin();
    const id = z.uuid().parse(userId);
    const parsed = z
      .object({
        role: z.enum(["user", "moderator", "admin"]).optional(),
        status: z.enum(["active", "banned"]).optional(),
      })
      .parse(change);
    await getDb().transaction(async (tx) => {
      await tx.update(users).set(parsed).where(eq(users.id, id));
      // Blocking signs the person out everywhere.
      if (parsed.status === "banned") await tx.delete(sessions).where(eq(sessions.userId, id));
    });
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

export async function closeReportAction(
  reportId: string,
  status: "resolved" | "dismissed",
  note: string,
): Promise<{ ok: boolean; message?: string }> {
  try {
    await requireAdmin();
    await closeReport(
      getDb(),
      z.uuid().parse(reportId),
      z.enum(["resolved", "dismissed"]).parse(status),
      z.string().max(1000).parse(note),
    );
    revalidatePath("/admin/reports");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}
