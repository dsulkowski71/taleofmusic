import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { emailTokens } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

export type TokenPurpose = "sign_in" | "verify_email" | "reset_password" | "change_email";

/** How long each kind of link works. */
export const TOKEN_LIFETIME_MINUTES: Record<TokenPurpose, number> = {
  sign_in: 15,
  verify_email: 24 * 60,
  reset_password: 60,
  change_email: 24 * 60,
};

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Creates a one-time token; earlier unused tokens of the same kind stop working. */
export async function issueToken(
  db: DbExecutor,
  input: { purpose: TokenPurpose; userId: string; newEmail?: string },
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  await db
    .update(emailTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(emailTokens.userId, input.userId),
        eq(emailTokens.purpose, input.purpose),
        isNull(emailTokens.usedAt),
      ),
    );
  // Clean up old rows on the way.
  await db
    .delete(emailTokens)
    .where(lt(emailTokens.expiresAt, new Date(now.getTime() - 7 * 86_400_000)));
  await db.insert(emailTokens).values({
    tokenHash: hash(token),
    purpose: input.purpose,
    userId: input.userId,
    newEmail: input.newEmail ?? null,
    expiresAt: new Date(now.getTime() + TOKEN_LIFETIME_MINUTES[input.purpose] * 60_000),
  });
  return token;
}

/** Looks a token up without using it (to show the confirmation page). */
export async function peekToken(db: DbExecutor, token: string, purpose: TokenPurpose) {
  if (!token || token.length > 100) return null;
  const [row] = await db
    .select()
    .from(emailTokens)
    .where(
      and(
        eq(emailTokens.tokenHash, hash(token)),
        eq(emailTokens.purpose, purpose),
        isNull(emailTokens.usedAt),
        gt(emailTokens.expiresAt, new Date()),
      ),
    );
  return row ?? null;
}

/** Uses a token once. Returns null when it is unknown, used or expired. */
export async function consumeToken(db: DbExecutor, token: string, purpose: TokenPurpose) {
  if (!token || token.length > 100) return null;
  const [row] = await db
    .update(emailTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(emailTokens.tokenHash, hash(token)),
        eq(emailTokens.purpose, purpose),
        isNull(emailTokens.usedAt),
        gt(emailTokens.expiresAt, new Date()),
      ),
    )
    .returning();
  return row ?? null;
}
