import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../../src/server/db/schema";
import { getTestDatabaseUrl } from "./global-setup";

export function createTestDb() {
  const pool = new Pool({ connectionString: getTestDatabaseUrl(), max: 3 });
  return { db: drizzle(pool, { schema }), pool };
}

let counter = 0;
/** Unique, obviously synthetic slug for test rows. */
export function testSlug(prefix: string): string {
  counter += 1;
  return `${prefix}-${process.pid}-${counter}`;
}

/** Expects a database error with the given constraint name. */
export async function expectConstraintError(promise: Promise<unknown>, constraint: string) {
  try {
    await promise;
  } catch (error) {
    const cause = (error as { cause?: { constraint?: string } }).cause;
    const name = cause?.constraint ?? (error as { constraint?: string }).constraint;
    if (name === constraint) return;
    throw new Error(`Expected constraint "${constraint}", got "${name ?? String(error)}"`);
  }
  throw new Error(`Expected constraint "${constraint}" to be violated, but the query succeeded.`);
}
