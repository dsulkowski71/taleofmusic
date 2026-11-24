import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit: generates SQL migrations from src/server/db/schema into ./drizzle
 * and applies them (`pnpm db:migrate`) to the database in DATABASE_URL.
 * Production migrations are applied only as a separate, approved step.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: {
    // Only `db:migrate` connects; `db:generate` works offline.
    url: process.env.DATABASE_URL ?? "postgresql://localhost:5432/not_configured",
  },
  strict: true,
  verbose: true,
});
