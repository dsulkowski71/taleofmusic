"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isDatabaseConfigured, serverEnv } from "@/config/env.server";
import { toAppError, isAppError } from "@/lib/errors";
import {
  changePassword,
  deleteAccount,
  signIn,
  signUp,
  updateProfile,
} from "@/server/auth/accounts";
import {
  openLink,
  requestEmailChange,
  sendPasswordReset,
  sendSignInLink,
  sendVerificationLink,
} from "@/server/auth/email-flows";
import type { TokenPurpose } from "@/server/auth/email-tokens";
import { isMailEnabled } from "@/server/mail/mailer";
import {
  currentSessionHash,
  endSession,
  getCurrentUser,
  SESSION_COOKIE,
  startSession,
} from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { clientKey } from "@/server/search/rate-limit";
import {
  likeLimiter,
  signInLimiter,
  signUpLimiter,
  guestSetLimiter,
  submitLimiter,
  voteLimiter,
} from "@/server/community/rate-limits";
import {
  addEvidence,
  createSubmission,
  voteOnSubmission,
  withdrawSubmission,
} from "@/server/community/submissions";
import { submitMediaLink } from "@/server/community/media-links";
import { submitSetFromLink } from "@/server/community/set-submissions";
import { setLike } from "@/server/engagement/engagement";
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

/** With email set up, suggestions and votes need a confirmed address (stops throwaway spam). */
function needsVerification(user: { emailVerified: boolean }): FormState {
  return isMailEnabled() && !user.emailVerified
    ? {
        ok: false,
        message:
          "Confirm your email address first — use the link we sent you, or send a new one from your account.",
      }
    : null;
}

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
    if (isMailEnabled()) {
      // Best effort: the account works; the link can be sent again from the account page.
      await sendVerificationLink(db, result.userId).catch((error: unknown) =>
        console.error("[mail]", error),
      );
    }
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
    // No account needed: every suggestion waits for a moderator anyway.
    const user = await getCurrentUser();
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
    if (user) revalidatePath("/account");
    return {
      ok: true,
      message: user
        ? "Thanks! Your suggestion is waiting for a moderator. Follow it in your account."
        : "Thanks! A moderator will check your suggestion before the tracklist changes.",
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

export async function addMediaLinkAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: "Sign in to add a link." };
    const unverified = needsVerification(user);
    if (unverified) return unverified;
    if (!submitLimiter.take(clientKey(await headers())).ok) {
      return { ok: false, message: "Too many changes from your network. Try again later." };
    }
    const result = await submitMediaLink(getDb(), user, fields(form, ["setId", "position", "url"]));
    if (!result.ok) return result;
    return { ok: true, message: "Thanks! The link shows after a moderator checks it." };
  } catch (error) {
    return fail(error);
  }
}

/** Like (and save) or unlike a set or track. Returns the new total. */
export async function setLikeAction(
  kind: "set" | "track",
  targetId: string,
  liked: boolean,
): Promise<{ ok: boolean; message?: string; likes?: number }> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: "Sign in to save and like." };
    if (kind !== "set" && kind !== "track") return { ok: false, message: "Not found." };
    if (!likeLimiter.take(clientKey(await headers())).ok) {
      return { ok: false, message: "Too many changes. Try again later." };
    }
    const result = await setLike(getDb(), user.id, kind, String(targetId), liked === true);
    if (!result.ok) return result;
    revalidatePath("/account/saved");
    return { ok: true, likes: result.likes };
  } catch (error) {
    return fail(error) ?? { ok: false };
  }
}

export type AddSetState =
  | null
  | { ok: false; message: string; existingSlug?: string | null }
  | {
      ok: true;
      summary: { title: string; performers: string; tracks: number; found: string[] };
      signedIn?: boolean;
    };

/**
 * Anyone adds a set from a link (an account is optional); it is saved as a draft for an editor
 * to check. Without an account it is limited per network.
 */
export async function addSetAction(_: AddSetState, form: FormData): Promise<AddSetState> {
  try {
    const user = await getCurrentUser();
    if (user) {
      const unverified = needsVerification(user);
      if (unverified) return { ok: false, message: unverified.message };
    }
    if (String(form.get("website") ?? "")) return { ok: false, message: "Check the form." };
    const network = clientKey(await headers());
    if (!submitLimiter.take(network).ok || (!user && !guestSetLimiter.take(network).ok)) {
      return { ok: false, message: "Too many sets from your network. Try again later." };
    }
    const pasted = [String(form.get("url") ?? ""), String(form.get("details") ?? "")]
      .join("\n")
      .slice(0, 50_000);
    const result = await submitSetFromLink(getDb(), user ?? null, pasted, {
      fetchEnabled: serverEnv.SET_IMPORT_FETCH_ENABLED,
      youtubeApiKey: serverEnv.YOUTUBE_API_KEY,
    });
    if (!result.ok) return result;
    revalidatePath("/admin/sets");
    return { ok: true, summary: result.summary, signedIn: Boolean(user) };
  } catch (error) {
    const failed = fail(error);
    return { ok: false, message: failed?.message ?? "Something went wrong." };
  }
}

export async function withdrawSubmissionAction(submissionId: string): Promise<FormState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: "Sign in again to withdraw." };
    if (!submitLimiter.take(clientKey(await headers())).ok) {
      return { ok: false, message: "Too many changes from your network. Try again later." };
    }
    const result = await withdrawSubmission(getDb(), user, String(submissionId));
    if (!result.ok) return result;
    revalidatePath(`/account/submissions/${submissionId}`);
    revalidatePath("/account");
    return { ok: true, message: "Suggestion withdrawn." };
  } catch (error) {
    return fail(error);
  }
}

export async function voteAction(submissionId: string, value: -1 | 0 | 1): Promise<FormState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: "Sign in to vote." };
    const unverified = needsVerification(user);
    if (unverified) return unverified;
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

/* ---------- Email links ---------- */

const sentMessage =
  "If an account uses this address, we've sent it a link. Check your inbox (and the spam folder).";

async function emailRequest(
  form: FormData,
  send: (email: string) => Promise<void>,
): Promise<FormState> {
  if (!isDatabaseConfigured() || !isMailEnabled()) {
    return {
      ok: false,
      message: "Email links are not available right now. Sign in with your password.",
    };
  }
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase()
    .slice(0, 254);
  if (String(form.get("website") ?? "")) return { ok: true, message: sentMessage };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return { ok: false, field: "email", message: "Enter a valid email address." };
  // Per address and per network, so nobody can flood an inbox.
  const key = clientKey(await headers());
  if (!signUpLimiter.take(`mail|${email}`).ok || !submitLimiter.take(`mail|${key}`).ok) {
    return { ok: false, message: "Too many emails requested. Try again later." };
  }
  try {
    await send(email);
  } catch (error) {
    console.error("[mail]", error);
    return { ok: false, message: "The email couldn't be sent. Try again in a moment." };
  }
  return { ok: true, message: sentMessage };
}

export async function requestSignInLinkAction(_: FormState, form: FormData): Promise<FormState> {
  return emailRequest(form, (email) => sendSignInLink(getDb(), email));
}

export async function requestPasswordResetAction(_: FormState, form: FormData): Promise<FormState> {
  return emailRequest(form, (email) => sendPasswordReset(getDb(), email));
}

export async function resendVerificationAction(_: FormState): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Sign in again." };
  if (user.emailVerified) return { ok: true, message: "Your email address is already confirmed." };
  if (!isMailEnabled()) return { ok: false, message: "Email is not available right now." };
  if (!signUpLimiter.take(`mail|${user.email}`).ok) {
    return { ok: false, message: "Too many emails requested. Try again later." };
  }
  try {
    await sendVerificationLink(getDb(), user.id);
  } catch (error) {
    console.error("[mail]", error);
    return { ok: false, message: "The email couldn't be sent. Try again in a moment." };
  }
  return { ok: true, message: `We've sent a new link to ${user.email}.` };
}

const PURPOSES: TokenPurpose[] = ["sign_in", "verify_email", "reset_password", "change_email"];

/** Second step of an email link (the button on /auth/link), so link scanners can't use it up. */
export async function openLinkAction(_: FormState, form: FormData): Promise<FormState> {
  const purpose = String(form.get("purpose") ?? "") as TokenPurpose;
  if (!PURPOSES.includes(purpose)) return { ok: false, message: "This link is not valid." };
  let destination: string | null = null;
  try {
    const db = getDb();
    const outcome = await db.transaction((tx) =>
      openLink(tx, purpose, String(form.get("token") ?? ""), {
        newPassword: String(form.get("newPassword") ?? ""),
      }),
    );
    if (!outcome.ok) return outcome;
    if (outcome.startSession) {
      await startSession(db, outcome.userId);
      destination = "/account";
    } else {
      return { ok: true, message: outcome.message };
    }
  } catch (error) {
    return fail(error);
  }
  redirect(destination as never);
}

/* ---------- Settings ---------- */

export async function updateProfileAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: "Sign in again." };
    const result = await updateProfile(getDb(), user.id, {
      displayName: String(form.get("displayName") ?? ""),
      profilePublic: form.get("profilePublic") === "on",
    });
    if (!result.ok) return result;
    revalidatePath("/account");
    return { ok: true, message: "Profile saved." };
  } catch (error) {
    return fail(error);
  }
}

export async function changePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: "Sign in again." };
    if (!signInLimiter.take(`${clientKey(await headers())}|password|${user.id}`).ok) {
      return { ok: false, message: "Too many attempts. Wait 15 minutes and try again." };
    }
    const result = await changePassword(
      getDb(),
      user.id,
      {
        currentPassword: String(form.get("currentPassword") ?? ""),
        newPassword: String(form.get("newPassword") ?? ""),
      },
      await currentSessionHash(),
    );
    if (!result.ok) return result;
    return { ok: true, message: "Password changed. Other devices were signed out." };
  } catch (error) {
    return fail(error);
  }
}

export async function changeEmailAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: "Sign in again." };
    if (!isMailEnabled())
      return { ok: false, message: "Changing the email address is not available right now." };
    if (!signInLimiter.take(`${clientKey(await headers())}|email|${user.id}`).ok) {
      return { ok: false, message: "Too many attempts. Wait 15 minutes and try again." };
    }
    const result = await requestEmailChange(getDb(), user.id, {
      password: String(form.get("password") ?? ""),
      newEmail: String(form.get("newEmail") ?? ""),
    });
    if (!result.ok) return result;
    return { ok: true, message: "Open the link we sent to the new address to finish the change." };
  } catch (error) {
    return fail(error);
  }
}
