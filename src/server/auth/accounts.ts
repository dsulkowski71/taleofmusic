import { eq } from "drizzle-orm";
import { signInSchema, signUpSchema } from "@/features/accounts/schema";
import { dummyPasswordHash, hashPassword, verifyPassword } from "@/server/auth/password";
import { users } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

type Result = { ok: true; userId: string } | { ok: false; message: string; field?: string };

export async function signUp(db: DbExecutor, input: unknown): Promise<Result> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      message: issue?.message ?? "Check the form.",
      field: String(issue?.path[0] ?? ""),
    };
  }
  const { email, displayName, password } = parsed.data;
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (existing) {
    return {
      ok: false,
      field: "email",
      message: "An account with this email already exists. Sign in instead.",
    };
  }
  const [created] = await db
    .insert(users)
    .values({ email, displayName, passwordHash: await hashPassword(password) })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  if (!created) {
    return {
      ok: false,
      field: "email",
      message: "An account with this email already exists. Sign in instead.",
    };
  }
  return { ok: true, userId: created.id };
}

/** Same message for an unknown email and a wrong password, so accounts can't be probed. */
export async function signIn(db: DbExecutor, input: unknown): Promise<Result> {
  const parsed = signInSchema.safeParse(input);
  const wrong = { ok: false as const, message: "Email or password is incorrect." };
  if (!parsed.success) return wrong;
  const { email, password } = parsed.data;
  const [user] = await db.select().from(users).where(eq(users.email, email));
  const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyPasswordHash()));
  if (!user || !valid) return wrong;
  if (user.status !== "active") return { ok: false, message: "This account is blocked." };
  await db.update(users).set({ lastSignInAt: new Date() }).where(eq(users.id, user.id));
  return { ok: true, userId: user.id };
}
