import { mkdirSync, writeFileSync } from "node:fs";

/**
 * Runs once before the checks: the first request after a quiet spell starts the app on the
 * server (Passenger stops it when idle). Measures how long that first answer takes, so the
 * report shows what the first visitor waits, and the checks then run against a warm app.
 */
export default async function warmUp() {
  const base = (process.env.LIVE_URL ?? "https://taleofmusic.com").replace(/\/$/, "");
  const measure = async (path: string) => {
    const started = Date.now();
    try {
      const response = await fetch(`${base}${path}`, {
        headers: { "User-Agent": "TaleofmusicLiveMonitor" },
        signal: AbortSignal.timeout(180_000),
      });
      await response.text();
      return { path, status: response.status, ms: Date.now() - started };
    } catch (error) {
      return { path, status: 0, ms: Date.now() - started, error: String(error) };
    }
  };
  const first = await measure("/api/health");
  const health = await fetch(`${base}/api/health`)
    .then((r) => r.json())
    .catch(() => ({}));
  const home = await measure("/");
  const again = await measure("/");
  const result = {
    first,
    uptimeSeconds: (health as { uptimeSeconds?: number }).uptimeSeconds,
    home,
    again,
  };
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/live-warmup.json", JSON.stringify(result, null, 2));
}
