import "server-only";
import { serverEnv } from "@/config/env.server";
import { createRateLimiter } from "@/server/search/rate-limit";

const scale = serverEnv.RATE_LIMIT_SCALE;

/** In-memory limits for account and community forms (per client address). */
export const signInLimiter = createRateLimiter({ limit: 10 * scale, windowMs: 15 * 60_000 });
export const signUpLimiter = createRateLimiter({ limit: 5 * scale, windowMs: 60 * 60_000 });
/** Sets added without an account, per network. */
export const guestSetLimiter = createRateLimiter({ limit: 6 * scale, windowMs: 60 * 60_000 });
export const submitLimiter = createRateLimiter({ limit: 30 * scale, windowMs: 60 * 60_000 });
export const voteLimiter = createRateLimiter({ limit: 120 * scale, windowMs: 60 * 60_000 });
export const viewLimiter = createRateLimiter({ limit: 300 * scale, windowMs: 60 * 60_000 });
export const likeLimiter = createRateLimiter({ limit: 200 * scale, windowMs: 60 * 60_000 });
