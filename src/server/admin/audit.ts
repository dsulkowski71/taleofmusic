import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { adminAuditLog } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";

export type AuditActor = { userId: string | null; role: "admin" | "moderator"; name: string };

export type AuditEntry = {
  action: string;
  entityKind: string;
  entityId?: string | null;
  summary: string;
  before?: unknown;
  after?: unknown;
};

/** Writes one audit row. Call inside the same transaction as the change it records. */
export async function recordAudit(
  db: DbExecutor,
  actor: AuditActor,
  entry: AuditEntry,
): Promise<void> {
  await db.insert(adminAuditLog).values({
    actorUserId: actor.userId,
    actorRole: actor.role,
    actorName: actor.name.slice(0, 80),
    action: entry.action.slice(0, 60),
    entityKind: entry.entityKind.slice(0, 40),
    entityId: entry.entityId ?? null,
    summary: entry.summary.slice(0, 2000),
    before: entry.before === undefined ? null : (entry.before as object),
    after: entry.after === undefined ? null : (entry.after as object),
  });
}

export const AUDIT_PAGE_SIZE = 50;

export async function listAudit(
  db: DbExecutor,
  filter: { q?: string; kind?: string; entityId?: string; page?: number },
) {
  const conditions: (SQL | undefined)[] = [];
  if (filter.kind) conditions.push(eq(adminAuditLog.entityKind, filter.kind));
  if (filter.entityId) conditions.push(eq(adminAuditLog.entityId, filter.entityId));
  if (filter.q) {
    const pattern = `%${filter.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    conditions.push(
      or(ilike(adminAuditLog.summary, pattern), ilike(adminAuditLog.actorName, pattern)),
    );
  }
  const page = Math.max(1, Math.min(filter.page ?? 1, 200));
  const rows = await db
    .select()
    .from(adminAuditLog)
    .where(and(...conditions))
    .orderBy(desc(adminAuditLog.createdAt), desc(sql`${adminAuditLog.id}`))
    .offset((page - 1) * AUDIT_PAGE_SIZE)
    .limit(AUDIT_PAGE_SIZE + 1);
  return { rows: rows.slice(0, AUDIT_PAGE_SIZE), hasMore: rows.length > AUDIT_PAGE_SIZE, page };
}
