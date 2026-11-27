import { sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";

/** Kept when the catalogue is cleared: the watched channels. */
const KEEP = ["watch_sources"];

/**
 * Empties the database for a fresh start: every set, tracklist, track, artist, festival, event,
 * venue, suggestion, account, statistic and audit entry. Keeps the watched channels (checked again
 * right away). Cannot be undone.
 */
export async function resetCatalogue(db: Database): Promise<{ tables: number }> {
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ tablename: string }>(sql`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename NOT IN (${sql.join(
        KEEP.map((t) => sql`${t}`),
        sql`, `,
      )})`);
    const names = rows.map((r) => r.tablename).filter((name) => /^[a-z_][a-z0-9_]*$/.test(name));
    if (names.length > 0) {
      // No CASCADE: a table that still points at a kept one would stop here instead of silently
      // emptying something we meant to keep.
      await tx.execute(
        sql.raw(`TRUNCATE TABLE ${names.map((n) => `"${n}"`).join(", ")} RESTART IDENTITY`),
      );
    }
    await tx.execute(sql`UPDATE watch_sources SET last_checked_at = NULL, last_error = NULL`);
    return { tables: names.length };
  });
}
