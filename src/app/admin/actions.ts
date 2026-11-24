"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serverEnv } from "@/config/env.server";
import { saveSetSchema, type SaveSetInput } from "@/features/set-editor/schema";
import { isAppError, toAppError } from "@/lib/errors";
import { requireAdmin } from "@/server/admin/require-admin";
import { getDb } from "@/server/db/client";
import { importFromUrl, type ImportOutcome } from "@/server/import/import-service";
import { changeSetSlug } from "@/server/sets/public-sets";
import { publishSet, saveSet, unpublishSet, type SaveResult } from "@/server/sets/set-service";

/** Messages shown to the editor never include technical details. */
function failure(error: unknown): { ok: false; message: string } {
  const appError = toAppError(error);
  if (!isAppError(error)) console.error("[admin action]", error);
  return { ok: false, message: appError.message };
}

export async function previewImportAction(url: string): Promise<ImportOutcome> {
  try {
    await requireAdmin();
    const input = z.string().max(2048).parse(url);
    return await importFromUrl(input, {
      fetchEnabled: serverEnv.SET_IMPORT_FETCH_ENABLED,
      youtubeApiKey: serverEnv.YOUTUBE_API_KEY,
    });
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
