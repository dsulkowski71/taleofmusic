import { and, count, desc, eq, gt, sql } from "drizzle-orm";
import { siteConfig } from "@/config/site";
import { reportSchema, toSitePath } from "@/features/community/report-schema";
import { contentReports } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

export const REPORTS_PER_HOUR_SITEWIDE = 200;

export async function createReport(
  db: DbExecutor,
  input: unknown,
  userId: string | null,
): Promise<{ ok: true } | { ok: false; message: string; field?: string }> {
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      message: issue?.message ?? "Check the form.",
      field: String(issue?.path[0] ?? ""),
    };
  }
  const value = parsed.data;
  const pagePath = toSitePath(value.page, siteConfig.url);
  if (!pagePath) {
    return {
      ok: false,
      field: "page",
      message: `Paste the address of a page on ${siteConfig.domain}.`,
    };
  }
  if (value.reason === "copyright" && value.goodFaith !== "yes") {
    return {
      ok: false,
      field: "goodFaith",
      message:
        "Confirm that you are the rights holder or act for them, and that the notice is accurate.",
    };
  }
  // A flood of notices from scripts must not bury real ones.
  const [recent] = await db
    .select({ n: count() })
    .from(contentReports)
    .where(gt(contentReports.createdAt, sql`now() - interval '1 hour'`));
  if ((recent?.n ?? 0) >= REPORTS_PER_HOUR_SITEWIDE) {
    return {
      ok: false,
      message: "We're receiving too many reports right now. Please email us instead.",
    };
  }
  await db.insert(contentReports).values({
    reason: value.reason,
    pagePath,
    details: value.details,
    contactEmail: value.email || null,
    reporterName: value.name || null,
    userId,
  });
  return { ok: true };
}

export async function listReports(
  db: DbExecutor,
  status: "open" | "resolved" | "dismissed" = "open",
) {
  return db
    .select()
    .from(contentReports)
    .where(eq(contentReports.status, status))
    .orderBy(status === "open" ? contentReports.createdAt : desc(contentReports.resolvedAt))
    .limit(200);
}

export async function closeReport(
  db: DbExecutor,
  id: string,
  status: "resolved" | "dismissed",
  note: string,
) {
  await db
    .update(contentReports)
    .set({ status, resolutionNote: note.slice(0, 1000) || null, resolvedAt: new Date() })
    .where(and(eq(contentReports.id, id), eq(contentReports.status, "open")));
}
