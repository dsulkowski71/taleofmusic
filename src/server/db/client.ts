import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { serverEnv } from "@/config/env.server";
import { AppError } from "@/lib/errors";
import * as schema from "@/server/db/schema";

export type Database = NodePgDatabase<typeof schema>;

/**
 * Shared hosting limits concurrent database connections, so the pool stays small.
 * One Node.js process on SEOHOST → at most this many connections.
 */
const POOL_MAX_CONNECTIONS = 5;

const globalForDb = globalThis as unknown as { taleofmusicDb?: Database };

/**
 * Returns the database (created on first use). Throws SERVICE_UNAVAILABLE when
 * DATABASE_URL is not set, so pages can show a clear message instead of crashing.
 * Server-only: never import from client components.
 */
export function getDb(): Database {
  if (!serverEnv.DATABASE_URL) {
    throw new AppError("SERVICE_UNAVAILABLE", "The database is not configured yet.");
  }
  if (!globalForDb.taleofmusicDb) {
    // Encrypted and verified connection when a CA certificate is configured (hosted database).
    const caFile = serverEnv.DATABASE_SSL_ROOT_CERT;
    const pool = new Pool({
      connectionString: serverEnv.DATABASE_URL,
      ...(caFile
        ? {
            ssl: {
              ca: readFileSync(path.resolve(process.cwd(), caFile), "utf8"),
              rejectUnauthorized: true,
            },
          }
        : {}),
      max: POOL_MAX_CONNECTIONS,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
    globalForDb.taleofmusicDb = drizzle(pool, { schema });
  }
  return globalForDb.taleofmusicDb;
}
