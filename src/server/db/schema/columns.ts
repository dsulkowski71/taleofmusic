import { sql } from "drizzle-orm";
import { type AnyPgColumn, boolean, check, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { visibility } from "./enums";

/**
 * Shared column sets. Schema files use relative imports only, because drizzle-kit
 * loads them outside Next.js (no "@/" path aliases there).
 */

export const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** Visibility and indexability are separate decisions; see `publicationCheck`. */
export const publication = {
  visibility: visibility("visibility").notNull().default("draft"),
  indexable: boolean("indexable").notNull().default(false),
};

/** A page may be indexed only when it is published. */
export const publicationCheck = (
  tableName: string,
  t: { indexable: AnyPgColumn; visibility: AnyPgColumn },
) =>
  check(
    `${tableName}_indexable_requires_published`,
    sql`${t.indexable} = false OR ${t.visibility} = 'published'`,
  );

/** URL slug: lowercase letters, digits and single hyphens. */
export const slugColumn = () => varchar("slug", { length: 160 }).notNull();

export const slugCheck = (tableName: string, column: AnyPgColumn) =>
  check(`${tableName}_slug_format`, sql`${column} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`);

/** Primary key shared with the entity registry (no own default: it comes from `entities`). */
export const entityId = () => uuid("id").primaryKey();
