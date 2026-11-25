import { index, jsonb, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { userRole, users } from "./community";

/**
 * Audit log of editorial decisions: who changed what, when, and how it looked before and after.
 * Append-only — the application never updates or deletes rows here.
 */
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** NULL = the editor signed in with the editor password (no personal account). */
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    actorRole: userRole("actor_role").notNull(),
    actorName: varchar("actor_name", { length: 80 }).notNull(),
    /** e.g. "set.publish", "artist.update", "alias.remove", "review.accept". */
    action: varchar("action", { length: 60 }).notNull(),
    entityKind: varchar("entity_kind", { length: 40 }).notNull(),
    entityId: varchar("entity_id", { length: 64 }),
    /** One line for the list, e.g. "Renamed “A” to “B”". */
    summary: text("summary").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("admin_audit_created_idx").on(t.createdAt),
    index("admin_audit_entity_idx").on(t.entityKind, t.entityId),
  ],
);
