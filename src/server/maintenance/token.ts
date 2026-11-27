import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { serverEnv } from "@/config/env.server";

/** "Authorization: Bearer <MAINTENANCE_TOKEN>" — for GitHub Actions jobs only. */
export function hasMaintenanceToken(request: NextRequest): boolean {
  const expected = serverEnv.MAINTENANCE_TOKEN;
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!expected || !given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}
