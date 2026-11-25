import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { Database } from "@/server/db/client";

/**
 * Database migrations for the running site. The SQL files from ./drizzle are shipped with the
 * build; an admin applies pending ones from the panel (never automatically on start), so a
 * production schema change is always a deliberate, approved step.
 */

type JournalEntry = { idx: number; when: number; tag: string };

/** Folder with the migration files: next to server.js in the build, ./drizzle in development. */
export function migrationsFolder(): string {
  return path.join(process.cwd(), "drizzle");
}

function journal(): JournalEntry[] {
  const file = path.join(migrationsFolder(), "meta", "_journal.json");
  if (!existsSync(file)) return [];
  return (JSON.parse(readFileSync(file, "utf8")) as { entries: JournalEntry[] }).entries;
}

export type MigrationStatus = {
  available: boolean;
  applied: number;
  pending: string[];
  lastApplied: string | null;
};

/** Which shipped migrations the database already has (Drizzle's own bookkeeping table). */
export async function migrationStatus(db: Database): Promise<MigrationStatus> {
  const entries = journal();
  if (entries.length === 0) return { available: false, applied: 0, pending: [], lastApplied: null };
  const exists = await db.execute<{ present: boolean }>(
    sql`SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS present`,
  );
  let last = 0;
  if (exists.rows[0]?.present) {
    const rows = await db.execute<{ created_at: string | null }>(
      sql`SELECT max(created_at)::text AS created_at FROM drizzle.__drizzle_migrations`,
    );
    last = Number(rows.rows[0]?.created_at ?? 0);
  }
  const applied = entries.filter((e) => e.when <= last);
  return {
    available: true,
    applied: applied.length,
    pending: entries.filter((e) => e.when > last).map((e) => e.tag),
    lastApplied: applied.at(-1)?.tag ?? null,
  };
}

/** Applies every pending migration in order, inside Drizzle's migration transaction. */
export async function applyMigrations(db: Database): Promise<MigrationStatus> {
  await migrate(db, { migrationsFolder: migrationsFolder() });
  return migrationStatus(db);
}
