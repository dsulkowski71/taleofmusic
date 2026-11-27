import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://127.0.0.1:${PORT}`;

/**
 * End-to-end tests run against the real production server (standalone build),
 * the same way the app runs on SEOHOST. Run `pnpm build` before `pnpm test:e2e`.
 */
/** Where test emails land; e2e/mail.ts reads them (same rule). */
const OUTBOX_DIR =
  process.env.MAIL_OUTBOX_DIR ?? path.join(process.cwd(), "test-results", "outbox");

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node .next/standalone/server.js",
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    // Server errors appear in the CI log next to the failing test.
    stderr: "pipe",
    env: {
      PORT: String(PORT),
      HOSTNAME: "127.0.0.1",
      NEXT_PUBLIC_SITE_URL: baseURL,
      // Editor tests: test database and test credentials (never production values).
      DATABASE_URL: process.env.DATABASE_URL ?? "",
      ADMIN_USERNAME: process.env.ADMIN_USERNAME ?? "",
      ADMIN_PASSWORD: process.env.ADMIN_PASSWORD ?? "",
      SET_IMPORT_FETCH_ENABLED: process.env.SET_IMPORT_FETCH_ENABLED ?? "false",
      // Tests check the home page right after changing data.
      HOME_CACHE_SECONDS: "0",
      INDEX_GRADUAL: "off",
      RATE_LIMIT_SCALE: process.env.RATE_LIMIT_SCALE ?? "50",
      // Emails are written as files the tests read (never sent).
      MAIL_TRANSPORT: "file",
      MAIL_OUTBOX_DIR: OUTBOX_DIR,
    },
  },
});
