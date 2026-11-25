import { describe, expect, it } from "vitest";
import { clientKey, createRateLimiter } from "@/server/search/rate-limit";

describe("createRateLimiter", () => {
  it("allows up to the limit per window, then asks to wait", () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000 });
    expect(limiter.take("a", 0).ok).toBe(true);
    expect(limiter.take("a", 100).ok).toBe(true);
    expect(limiter.take("a", 200)).toEqual({ ok: false, retryAfterSeconds: 1 });
    // Other clients are not affected; the window slides.
    expect(limiter.take("b", 200).ok).toBe(true);
    expect(limiter.take("a", 1001).ok).toBe(true);
  });

  it("keeps memory bounded", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2 });
    limiter.take("a", 0);
    limiter.take("b", 0);
    limiter.take("c", 0);
    // "a" was evicted, so it starts fresh.
    expect(limiter.take("a", 1).ok).toBe(true);
  });
});

describe("clientKey", () => {
  it("uses the first forwarded address", () => {
    expect(clientKey(new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }))).toBe(
      "203.0.113.5",
    );
    expect(clientKey(new Headers({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
    expect(clientKey(new Headers())).toBe("unknown");
  });
});
