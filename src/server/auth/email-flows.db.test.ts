import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { changePassword, signIn, signUp, updateProfile } from "@/server/auth/accounts";
import { openLink } from "@/server/auth/email-flows";
import { issueToken, peekToken } from "@/server/auth/email-tokens";
import { contributionStats, getPublicProfile } from "@/server/community/submissions";
import { emailTokens, sessions, users } from "@/server/db/schema";
import { createTestDb } from "../../../tests/db/helpers";

const { db, pool } = createTestDb();
afterAll(() => pool.end());
const tag = `${process.pid}`;
let n = 0;

async function account() {
  n += 1;
  const result = await signUp(db, {
    displayName: `Linker ${tag} ${n}`,
    email: `linker${tag}-${n}@example.com`,
    password: "first-long-password",
  });
  if (!result.ok) throw new Error(result.message);
  return result.userId;
}

describe("email links", () => {
  it("work once and only for their purpose", async () => {
    const userId = await account();
    const token = await issueToken(db, { purpose: "verify_email", userId });
    expect(await peekToken(db, token, "sign_in")).toBeNull();
    expect(await openLink(db, "sign_in", token)).toMatchObject({ ok: false });
    expect(await openLink(db, "verify_email", token)).toMatchObject({
      ok: true,
      startSession: false,
    });
    expect(await openLink(db, "verify_email", token)).toMatchObject({ ok: false });
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    expect(user?.emailVerifiedAt).toBeTruthy();
  });

  it("expire, and a new link cancels the previous one", async () => {
    const userId = await account();
    const first = await issueToken(db, { purpose: "sign_in", userId });
    const second = await issueToken(db, { purpose: "sign_in", userId });
    expect(await openLink(db, "sign_in", first)).toMatchObject({ ok: false });
    await db
      .update(emailTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(emailTokens.userId, userId));
    expect(await openLink(db, "sign_in", second)).toMatchObject({ ok: false });
  });

  it("store only a hash of the token", async () => {
    const userId = await account();
    const token = await issueToken(db, { purpose: "sign_in", userId });
    const rows = await db.select().from(emailTokens).where(eq(emailTokens.userId, userId));
    expect(rows.map((r) => r.tokenHash)).not.toContain(token);
    expect(rows[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("reset the password and sign out other devices", async () => {
    const userId = await account();
    await db
      .insert(sessions)
      .values({
        tokenHash: `s${tag}${n}`.padEnd(64, "a"),
        userId,
        expiresAt: new Date(Date.now() + 3600_000),
      });
    const token = await issueToken(db, { purpose: "reset_password", userId });
    expect(await openLink(db, "reset_password", token, { newPassword: "short" })).toMatchObject({
      ok: false,
      field: "newPassword",
    });
    // A too-short password doesn't use the link up.
    expect(
      await openLink(db, "reset_password", token, { newPassword: "second-long-password" }),
    ).toMatchObject({ ok: true });
    expect(await db.select().from(sessions).where(eq(sessions.userId, userId))).toEqual([]);
    expect(
      (
        await signIn(db, {
          email: `linker${tag}-${n}@example.com`,
          password: "second-long-password",
        })
      ).ok,
    ).toBe(true);
  });

  it("change the email only after the new address confirms it", async () => {
    const userId = await account();
    const token = await issueToken(db, {
      purpose: "change_email",
      userId,
      newEmail: `moved${tag}@example.com`,
    });
    const [before] = await db.select().from(users).where(eq(users.id, userId));
    expect(before?.email).not.toBe(`moved${tag}@example.com`);
    expect(await openLink(db, "change_email", token)).toMatchObject({ ok: true });
    const [after] = await db.select().from(users).where(eq(users.id, userId));
    expect(after).toMatchObject({ email: `moved${tag}@example.com` });
    expect(after?.emailVerifiedAt).toBeTruthy();
  });
});

describe("settings and profile", () => {
  it("keeps the profile private until the member turns it on", async () => {
    const userId = await account();
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    expect(user?.profileSlug).toBeTruthy();
    expect(await getPublicProfile(db, user?.profileSlug ?? "")).toBeNull();
    expect(
      await updateProfile(db, userId, { displayName: "x", profilePublic: true }),
    ).toMatchObject({ ok: false });
    expect(
      await updateProfile(db, userId, { displayName: `Renamed ${tag}`, profilePublic: true }),
    ).toEqual({ ok: true });
    const profile = await getPublicProfile(db, user?.profileSlug ?? "");
    expect(profile).toMatchObject({ displayName: `Renamed ${tag}`, accepted: 0 });
    expect(JSON.stringify(profile)).not.toContain("@example.com");
    expect(await contributionStats(db, userId)).toMatchObject({ total: 0, accepted: 0 });
  });

  it("changes the password only with the current one, keeping this device signed in", async () => {
    const userId = await account();
    const keep = `k${tag}${n}`.padEnd(64, "b");
    const other = `o${tag}${n}`.padEnd(64, "c");
    for (const tokenHash of [keep, other]) {
      await db
        .insert(sessions)
        .values({ tokenHash, userId, expiresAt: new Date(Date.now() + 3600_000) });
    }
    expect(
      await changePassword(
        db,
        userId,
        { currentPassword: "wrong-password", newPassword: "third-long-password" },
        keep,
      ),
    ).toMatchObject({ ok: false, field: "currentPassword" });
    expect(
      await changePassword(
        db,
        userId,
        { currentPassword: "first-long-password", newPassword: "third-long-password" },
        keep,
      ),
    ).toEqual({ ok: true });
    const left = await db.select().from(sessions).where(eq(sessions.userId, userId));
    expect(left.map((s) => s.tokenHash)).toEqual([keep]);
  });
});
