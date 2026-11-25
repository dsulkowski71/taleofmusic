"use server";

import { revalidatePath } from "next/cache";
import { isAppError, toAppError } from "@/lib/errors";
import { requireModerator } from "@/server/auth/require-moderator";
import { moderateSubmission } from "@/server/community/submissions";
import { getDb } from "@/server/db/client";

export type ModerationState = { ok: boolean; message: string; field?: string } | null;

export async function moderateAction(_: ModerationState, form: FormData): Promise<ModerationState> {
  try {
    const moderator = await requireModerator();
    const get = (name: string) => {
      const value = form.get(name);
      return typeof value === "string" ? value : undefined;
    };
    const input = {
      submissionId: get("submissionId") ?? "",
      action: get("action") ?? "",
      note: get("note") ?? "",
      duplicateOfId: get("duplicateOfId") ?? "",
      artist: get("artist"),
      title: get("title"),
      version: get("version"),
    };
    const result = await getDb().transaction((tx) =>
      moderateSubmission(tx, { userId: moderator.userId, role: moderator.role }, input),
    );
    if (!result.ok) return result;
    revalidatePath("/moderation");
    revalidatePath("/admin/moderation");
    return { ok: true, message: "Saved. The submitter can see the new status and your note." };
  } catch (error) {
    if (!isAppError(error)) console.error("[moderation]", error);
    return { ok: false, message: toAppError(error).message };
  }
}
