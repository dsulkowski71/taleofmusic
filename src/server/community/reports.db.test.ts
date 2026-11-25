import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { deleteAccount, signUp } from "@/server/auth/accounts";
import { closeReport, createReport, listReports } from "@/server/community/reports";
import { contentReports, djSets, entities, sessions, setSources, users } from "@/server/db/schema";
import { purgeExpiredYoutubeData } from "@/server/maintenance/platform-data";
import { createTestDb } from "../../../tests/db/helpers";

const { db, pool } = createTestDb();
afterAll(() => pool.end());
const tag = `${process.pid}`;

describe("content reports", () => {
  it("stores a report for a page on this site and closes it", async () => {
    const result = await createReport(
      db,
      {
        reason: "copyright",
        page: `/sets/report-test-${tag}`,
        details: "This page shows our artwork without permission, please remove it.",
        name: "Label Rights Team",
        email: "rights@example.com",
        goodFaith: "yes",
      },
      null,
    );
    expect(result.ok).toBe(true);
    const open = await listReports(db, "open");
    const report = open.find((r) => r.pagePath === `/sets/report-test-${tag}`);
    expect(report).toMatchObject({ reason: "copyright", contactEmail: "rights@example.com" });
    await closeReport(db, report?.id ?? "", "resolved", "Artwork removed.");
    const [closed] = await db
      .select()
      .from(contentReports)
      .where(eq(contentReports.id, report?.id ?? ""));
    expect(closed).toMatchObject({ status: "resolved", resolutionNote: "Artwork removed." });
  });

  it("refuses other sites and copyright notices without the statement", async () => {
    const base = {
      reason: "copyright",
      details: "Please remove this, it is our recording.",
      name: "",
      email: "",
    };
    expect(await createReport(db, { ...base, page: "https://evil.example/x" }, null)).toMatchObject(
      { ok: false, field: "page" },
    );
    expect(await createReport(db, { ...base, page: "/sets/x" }, null)).toMatchObject({
      ok: false,
      field: "goodFaith",
    });
  });
});

describe("account deletion", () => {
  it("needs the password and removes the account with its sessions", async () => {
    const created = await signUp(db, {
      displayName: `Leaver${tag}`,
      email: `leaver${tag}@example.com`,
      password: "a-long-test-password",
    });
    if (!created.ok) throw new Error(created.message);
    await db.insert(sessions).values({
      tokenHash: `t${tag}`.padEnd(64, "0"),
      userId: created.userId,
      expiresAt: new Date(Date.now() + 3600_000),
    });
    expect(await deleteAccount(db, created.userId, "wrong-password-here")).toMatchObject({
      ok: false,
    });
    expect(await deleteAccount(db, created.userId, "a-long-test-password")).toEqual({ ok: true });
    expect(await db.select().from(users).where(eq(users.id, created.userId))).toEqual([]);
    expect(await db.select().from(sessions).where(eq(sessions.userId, created.userId))).toEqual([]);
  });
});

describe("YouTube data retention", () => {
  it("removes YouTube texts older than 30 days and keeps others", async () => {
    const [entity] = await db.insert(entities).values({ kind: "dj_set" }).returning();
    if (!entity) throw new Error("entity");
    await db.insert(djSets).values({
      id: entity.id,
      slug: `retention-${tag}`,
      displayTitle: "Retention test",
      displayTitleNormalized: "retention test",
    });
    const old = new Date(Date.now() - 40 * 24 * 3600_000);
    const [yt] = await db
      .insert(setSources)
      .values({
        djSetId: entity.id,
        platform: "youtube",
        externalId: `yt${tag}`,
        url: `https://www.youtube.com/watch?v=yt${tag}`,
        originalTitle: "Old title",
        originalDescription: "Old description",
        thumbnailUrl: "https://i.ytimg.com/vi/x/maxresdefault.jpg",
        fetchedAt: old,
      })
      .returning();
    const [mc] = await db
      .insert(setSources)
      .values({
        djSetId: entity.id,
        platform: "mixcloud",
        externalId: `mc${tag}`,
        url: `https://www.mixcloud.com/x/mc${tag}/`,
        originalTitle: "Mixcloud title",
        fetchedAt: old,
      })
      .returning();
    expect(await purgeExpiredYoutubeData(db)).toBeGreaterThanOrEqual(1);
    const [ytAfter] = await db
      .select()
      .from(setSources)
      .where(eq(setSources.id, yt?.id ?? ""));
    expect(ytAfter).toMatchObject({
      originalTitle: null,
      originalDescription: null,
      thumbnailUrl: `https://i.ytimg.com/vi/yt${tag}/hqdefault.jpg`,
    });
    const [mcAfter] = await db
      .select()
      .from(setSources)
      .where(eq(setSources.id, mc?.id ?? ""));
    expect(mcAfter?.originalTitle).toBe("Mixcloud title");
  });
});
