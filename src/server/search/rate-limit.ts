/**
 * Small in-memory rate limiter (sliding window per key). The app runs as one Node process on
 * the hosting, so memory is enough to stop scripted floods of search requests; it resets on
 * restart and is not shared between processes.
 */

type Window = { hits: number[] };

export function createRateLimiter(options: { limit: number; windowMs: number; maxKeys?: number }) {
  const windows = new Map<string, Window>();
  const maxKeys = options.maxKeys ?? 10_000;

  return {
    /** Records one request; returns false when the key is over the limit. */
    take(key: string, now = Date.now()): { ok: boolean; retryAfterSeconds: number } {
      const from = now - options.windowMs;
      const window = windows.get(key) ?? { hits: [] };
      window.hits = window.hits.filter((time) => time > from);
      if (window.hits.length >= options.limit) {
        const oldest = window.hits[0] ?? now;
        windows.set(key, window);
        return {
          ok: false,
          retryAfterSeconds: Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000)),
        };
      }
      window.hits.push(now);
      // Re-insert so the Map keeps keys in least-recently-used order.
      windows.delete(key);
      windows.set(key, window);
      while (windows.size > maxKeys) {
        const oldestKey = windows.keys().next().value;
        if (oldestKey === undefined) break;
        windows.delete(oldestKey);
      }
      return { ok: true, retryAfterSeconds: 0 };
    },
  };
}

/** 60 searches a minute per client: generous for people, tight for scripts. */
export const searchRateLimiter = createRateLimiter({
  limit: 60 * Math.max(1, Number(process.env.RATE_LIMIT_SCALE) || 1),
  windowMs: 60_000,
});

/** Client key from proxy headers (the hosting sits behind a reverse proxy). */
export function clientKey(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip") || "unknown";
}
