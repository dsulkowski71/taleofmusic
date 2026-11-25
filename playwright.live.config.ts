import { defineConfig, devices } from "@playwright/test";

/**
 * Checks of the live site (https://taleofmusic.com by default).
 * Read-only: these tests only open pages and send requests that change nothing,
 * so they are safe to run against production at any time.
 *
 *   LIVE_URL=https://taleofmusic.com pnpm test:live
 */
const baseURL = (process.env.LIVE_URL ?? "https://taleofmusic.com").replace(/\/$/, "");

export default defineConfig({
  testDir: "./e2e-live",
  globalSetup: "./e2e-live/warm-up.ts",
  fullyParallel: true,
  workers: 4,
  retries: 1,
  timeout: 60_000,
  reporter: process.env.CI
    ? [["github"], ["json", { outputFile: "test-results/live.json" }]]
    : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    // "monitor" in the browser name: the view counter treats these visits as a bot,
    // so checking the live site never adds plays.
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        userAgent: `${devices["Desktop Chrome"].userAgent} TaleofmusicLiveMonitor`,
      },
    },
    {
      name: "mobile",
      use: {
        ...devices["Pixel 7"],
        userAgent: `${devices["Pixel 7"].userAgent} TaleofmusicLiveMonitor`,
      },
      grep: /@mobile/,
    },
  ],
});
