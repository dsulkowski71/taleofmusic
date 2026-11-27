import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Database tests: run against a real, disposable PostgreSQL (TEST_DATABASE_URL).
 * The global setup wipes the database and applies all migrations from scratch.
 * Never point TEST_DATABASE_URL at production.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.db.test.ts"],
    // Tests check indexing rules directly, without the gradual opening.
    env: { INDEX_GRADUAL: "off" },
    globalSetup: ["./tests/db/global-setup.ts"],
    // Tests share one database: run files one after another.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
