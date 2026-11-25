"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isDatabaseConfigured } from "@/config/env.server";
import { toAppError, isAppError } from "@/lib/errors";
import { deleteAccount, signIn, signUp } from "@/server/auth/accounts";
import { endSession, getCurrentUser, SESSION_COOKIE, startSession } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { clientKey } from "@/server/search/rate-limit";
import {
  signInLimiter,
  signUpLimiter,
  submitLimiter,
  voteLimiter,
} from "@/server/community/rate-limits";
import { addEvidence, createSubmission, voteOnSubmission } from "@/server/community/submissions";
import { createReport } from "@/server/community/reports";

export type FormState = { ok: boolean; message: string; field?: string } | null;

/** Only same-site paths are allowed as a destination after signing in. */
function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  return /^\/(?!\/)[\w\-/?=&#.%]*$/.test(next) && !next.startsWith("/admin") ? next : "/account";
}

function fail(error: unknown): FormState {
  if (!isAppError(error)) console.error("[account action]", error);
  return { ok: false, message: toAppError(error).message };
}

const fields = (form: FormData, names: string[]) =>
  Object.fromEntries(names.map((name) => [name, String(form.get(name) ?? "")]));

export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  if (!isDatabaseConfigured())
    return { ok: false, message: "Accounts are not available right now." };
  const key = clientKey(await headers());
  if (!signUpLimiter.take(key).ok) {
    return { ok: false, message: "Too many new accounts from your network. Try again later." };
  }
  let destination = "/account";
  try {
    const db = getDb();
    const result = await signUp(db, fields(form, ["displayName", "email", "password", "website"]));
    if (!result.ok) return result;
    await startSession(db, result.userId);
    destination = safeNext(form.get("next"));
  } catch (error) {
    return fail(error);
  }
  redirect(destination as never);
}

export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  if (!isDatabaseConfigured())
    return { ok: false, message: "Accounts are not available right now." };
  const email = String(form.get("email") ?? "").toLowerCase();
  const key = `${clientKey(await headers())}|${email}`;
  if (!signInLimiter.take(key).ok) {
    return { ok: false, message: "Too many attempts. Wait 15 minutes and try again." };
  }
  let destination = "/account";
  try {
    const db = getDb();
    const result = await signIn(db, fields(form, ["email", "password", "website"]));
    if (!result.ok) return result;
    await startSession(db, result.userId);
    destination = safeNext(form.get("next"));
  } catch (error) {
    return fail(error);
  }
  redirect(destination as never);
}

export async function signOutAction(): Promise<void> {
  if (isDatabaseConfigured()) await endSession(getDb());
  redirect("/");
}

export async function submitSuggestionAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: "Sign in to send a suggestion." };
    if (!submitLimiter.take(clientKey(await headers())).ok) {
      return { ok: false, message: "Too many suggestions from your network. Try again later." };
    }
    const input = {
      ...fields(form, [
        "setId",
        "kind",
        "timestamp",
        "artist",
        "title",
        "version",
        "details",
        "evidenceUrl",
        "website",
      ]),
      position: form.get("position") ? String(form.get("position")) : undefined,
    };
    const result = await createSubmission(getDb(), user, input);
    if (!result.ok) return result;
    revalidatePath("/account");
    return {
      ok: true,
      message: "Thanks! Your suggestion is waiting for a moderator. Follow it in your account.",
    };
  } catch (error) {
    return fail(error);
  }
}

export async function addEvidenceAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: "Sign in again to add evidence." };
    if (!submitLimiter.take(clientKey(await headers())).ok) {
      return { ok: false, message: "Too many changes from your network. Try again later." };
    }
    const input = fields(form, ["submissionId", "url", "note"]);
    const result = await addEvidence(getDb(), user, input);
    if (!result.ok) return result;
    revalidatePath(`/account/submissions/${input.submissionId}`);
    return { ok: true, message: "Evidence added." };
  } catch (error) {
    return fail(error);
  }
}

export async function voteAction(submissionId: string, value: -1 | 0 | 1): Promise<FormState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: "Sign in to vote." };
    if (!voteLimiter.take(clientKey(await headers())).ok) {
      return { ok: false, message: "Too many votes. Try again later." };
    }
    if (![-1, 0, 1].includes(value) || !/^[0-9a-f-]{36}$/i.test(String(submissionId))) {
      return { ok: false, message: "Invalid vote." };
    }
    const result = await voteOnSubmission(getDb(), user, submissionId, value);
    if (!result.ok) return result;
    return { ok: true, message: "Vote saved." };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteAccountAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: "Sign in again to delete your account." };
    if (!signInLimiter.take(`${clientKey(await headers())}|delete|${user.id}`).ok) {
      return { ok: false, message: "Too many attempts. Wait 15 minutes and try again." };
    }
    if (form.get("confirm") !== "DELETE") {
      return { ok: false, field: "confirm", message: "Type DELETE to confirm." };
    }
    const result = await deleteAccount(getDb(), user.id, String(form.get("password") ?? ""));
    if (!result.ok) return { ...result, field: "password" };
    (await cookies()).delete(SESSION_COOKIE);
  } catch (error) {
    return fail(error);
  }
  redirect("/?account=deleted" as never);
}

export async function reportAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    if (!isDatabaseConfigured())
      return { ok: false, message: "Reporting is not available right now — please email us." };
    if (!submitLimiter.take(`report|${clientKey(await headers())}`).ok) {
      return { ok: false, message: "Too many reports from your network. Please email us instead." };
    }
    const user = await getCurrentUser();
    const result = await createReport(
      getDb(),
      fields(form, ["reason", "page", "details", "name", "email", "goodFaith", "website"]),
      user?.id ?? null,
    );
    if (!result.ok) return result;
    return { ok: true, message: "Thank you. Your report was received and will be reviewed." };
  } catch (error) {
    return fail(error);
  }
}
