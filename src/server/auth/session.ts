import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { isDatabaseConfigured } from "@/config/env.server";
import { getDb } from "@/server/db/client";
import { sessions, users } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

export const SESSION_COOKIE = "tom_session";
const SESSION_DAYS = 30;

export type CurrentUser = {
  id: string;
  displayName: string;
  email: string;
  role: "user" | "moderator" | "admin";
  emailVerified: boolean;
  profileSlug: string | null;
  profilePublic: boolean;
};

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Creates a session and sets the httpOnly cookie. Call from a server action. */
export async function startSession(db: DbExecutor, userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  // Occasional clean-up of expired sessions.
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(db: DbExecutor): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  store.delete(SESSION_COOKIE);
}

/** The signed-in, active user, or null. Banned users are treated as signed out. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  if (!isDatabaseConfigured()) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const [row] = await getDb()
    .select({
      id: users.id,
      displayName: users.displayName,
      email: users.email,
      role: users.role,
      status: users.status,
      emailVerifiedAt: users.emailVerifiedAt,
      profileSlug: users.profileSlug,
      profilePublic: users.profilePublic,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())));
  if (!row || row.status !== "active") return null;
  return {
    id: row.id,
    displayName: row.displayName,
    email: row.email,
    role: row.role,
    emailVerified: Boolean(row.emailVerifiedAt),
    profileSlug: row.profileSlug,
    profilePublic: row.profilePublic,
  };
}

/** Hash of the current session token (to keep this device signed in after a password change). */
export async function currentSessionHash(): Promise<string | undefined> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? hashToken(token) : undefined;
}

export function canModerate(user: CurrentUser | null): boolean {
  return user?.role === "moderator" || user?.role === "admin";
}
