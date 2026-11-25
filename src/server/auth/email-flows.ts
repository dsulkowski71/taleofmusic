import { and, eq, ne } from "drizzle-orm";
import { siteConfig } from "@/config/site";
import { MIN_PASSWORD_LENGTH } from "@/features/accounts/schema";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import {
  consumeToken,
  issueToken,
  TOKEN_LIFETIME_MINUTES,
  type TokenPurpose,
} from "@/server/auth/email-tokens";
import { sessions, users } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { sendMail } from "@/server/mail/mailer";

/**
 * Email links: sign-in without a password, address confirmation, password reset, email change.
 * Requests always answer the same way whether or not an account exists, so addresses can't be
 * probed. Links open a confirmation page first, so mail scanners can't use them up.
 */

type Result = { ok: true } | { ok: false; message: string; field?: string };

export function linkFor(purpose: TokenPurpose, token: string): string {
  return `${siteConfig.url}/auth/link?purpose=${purpose}&token=${encodeURIComponent(token)}`;
}

const minutes = (purpose: TokenPurpose) => {
  const m = TOKEN_LIFETIME_MINUTES[purpose];
  return m >= 60 ? `${m / 60} hour${m === 60 ? "" : "s"}` : `${m} minutes`;
};

const footer = `\n\nIf you didn't ask for this, ignore this email — nothing changes.\n\n${siteConfig.name} · ${siteConfig.url}`;

async function userByEmail(db: DbExecutor, email: string) {
  const [user] = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase()));
  return user && user.status === "active" ? user : null;
}

export async function sendSignInLink(db: DbExecutor, email: string): Promise<void> {
  const user = await userByEmail(db, email);
  if (!user) return;
  const token = await issueToken(db, { purpose: "sign_in", userId: user.id });
  await sendMail({
    to: user.email,
    subject: "Your sign-in link",
    text: `Hi ${user.displayName},\n\nOpen this link to sign in (it works once, for ${minutes("sign_in")}):\n${linkFor("sign_in", token)}${footer}`,
  });
}

export async function sendVerificationLink(db: DbExecutor, userId: string): Promise<void> {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || user.emailVerifiedAt) return;
  const token = await issueToken(db, { purpose: "verify_email", userId: user.id });
  await sendMail({
    to: user.email,
    subject: "Confirm your email address",
    text: `Hi ${user.displayName},\n\nConfirm your email address to start sending suggestions:\n${linkFor("verify_email", token)}\n\nThe link works for ${minutes("verify_email")}.${footer}`,
  });
}

export async function sendPasswordReset(db: DbExecutor, email: string): Promise<void> {
  const user = await userByEmail(db, email);
  if (!user) return;
  const token = await issueToken(db, { purpose: "reset_password", userId: user.id });
  await sendMail({
    to: user.email,
    subject: "Reset your password",
    text: `Hi ${user.displayName},\n\nOpen this link to choose a new password (it works once, for ${minutes("reset_password")}):\n${linkFor("reset_password", token)}${footer}`,
  });
}

export async function requestEmailChange(
  db: DbExecutor,
  userId: string,
  input: { password: string; newEmail: string },
): Promise<Result> {
  const newEmail = input.newEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail) || newEmail.length > 254) {
    return { ok: false, field: "newEmail", message: "Enter a valid email address." };
  }
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) return { ok: false, message: "Account not found." };
  if (!(await verifyPassword(input.password, user.passwordHash))) {
    return { ok: false, field: "password", message: "The password is incorrect." };
  }
  if (newEmail === user.email)
    return { ok: false, field: "newEmail", message: "That is already your email." };
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, newEmail));
  // Same answer as success: don't reveal that another account uses the address.
  if (taken) return { ok: true };
  const token = await issueToken(db, { purpose: "change_email", userId, newEmail });
  await sendMail({
    to: newEmail,
    subject: "Confirm your new email address",
    text: `Hi ${user.displayName},\n\nOpen this link to use this address for your ${siteConfig.name} account:\n${linkFor("change_email", token)}\n\nThe link works for ${minutes("change_email")}.${footer}`,
  });
  return { ok: true };
}

/* ---------- Opening a link ---------- */

export type LinkOutcome =
  | { ok: true; purpose: TokenPurpose; userId: string; startSession: boolean; message: string }
  | { ok: false; message: string; field?: string };

const expired = {
  ok: false as const,
  message: "This link has expired or was already used. Ask for a new one.",
};

export async function openLink(
  db: DbExecutor,
  purpose: TokenPurpose,
  token: string,
  input: { newPassword?: string } = {},
): Promise<LinkOutcome> {
  if (purpose === "reset_password") {
    const password = input.newPassword ?? "";
    if (password.length < MIN_PASSWORD_LENGTH || password.length > 200) {
      return {
        ok: false,
        field: "newPassword",
        message: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
      };
    }
  }
  const row = await consumeToken(db, token, purpose);
  if (!row) return expired;
  const [user] = await db.select().from(users).where(eq(users.id, row.userId));
  if (!user || user.status !== "active") return expired;
  const now = new Date();

  switch (purpose) {
    case "sign_in":
      // Opening the link proves access to the inbox.
      await db
        .update(users)
        .set({ lastSignInAt: now, emailVerifiedAt: user.emailVerifiedAt ?? now })
        .where(eq(users.id, user.id));
      return {
        ok: true,
        purpose,
        userId: user.id,
        startSession: true,
        message: "You're signed in.",
      };
    case "verify_email":
      await db
        .update(users)
        .set({ emailVerifiedAt: user.emailVerifiedAt ?? now })
        .where(eq(users.id, user.id));
      return {
        ok: true,
        purpose,
        userId: user.id,
        startSession: false,
        message: "Your email address is confirmed.",
      };
    case "reset_password":
      await db
        .update(users)
        .set({
          passwordHash: await hashPassword(input.newPassword ?? ""),
          emailVerifiedAt: user.emailVerifiedAt ?? now,
        })
        .where(eq(users.id, user.id));
      // A new password signs every other device out.
      await db.delete(sessions).where(eq(sessions.userId, user.id));
      return {
        ok: true,
        purpose,
        userId: user.id,
        startSession: true,
        message: "Your new password is set.",
      };
    case "change_email": {
      const newEmail = row.newEmail ?? "";
      const [taken] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, newEmail), ne(users.id, user.id)));
      if (!newEmail || taken)
        return { ok: false, message: "This address can't be used. Try another one." };
      await db
        .update(users)
        .set({ email: newEmail, emailVerifiedAt: now })
        .where(eq(users.id, user.id));
      return {
        ok: true,
        purpose,
        userId: user.id,
        startSession: false,
        message: "Your email address is changed.",
      };
    }
  }
}
