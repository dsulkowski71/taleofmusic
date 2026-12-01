import { sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured } from "@/config/env.server";
import { getDb } from "@/server/db/client";
import { getHealthStatus } from "@/services/health";
import { readFileSync } from "node:fs";
import packageJson from "../../../../package.json";

/** Release stamp written by the deploy (lets it check the new build is the one running). */
let release: string | null | undefined;
function releaseStamp(): string | null {
  if (release === undefined) {
    try {
      release = readFileSync(".release", "utf8").trim() || null;
    } catch {
      release = null;
    }
  }
  return release;
}

export const dynamic = "force-dynamic";

/** "?check=db" also tries a query: "ok", or only the error code (never the address). */
async function databaseCheck(): Promise<string> {
  if (!isDatabaseConfigured()) return "not_configured";
  try {
    await Promise.race([
      getDb().execute(sql`select 1`),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 5000)),
    ]);
    return "ok";
  } catch (error) {
    // Drizzle wraps the driver error: the reason is in `cause` (e.g. ECONNREFUSED, 28P01).
    const cause = (error as { cause?: unknown }).cause ?? error;
    const code = (cause as { code?: string }).code;
    const message = cause instanceof Error ? cause.message : String(cause);
    const safe = message.replace(/\S+@\S+|postgres\S*/g, "…").slice(0, 120);
    console.error("[health] database check failed:", code ?? "", safe);
    return `error: ${code ? `${code} ` : ""}${safe}`;
  }
}

export async function GET(request: NextRequest) {
  const health = getHealthStatus({
    version: packageJson.version,
    uptimeSeconds: () => process.uptime(),
    now: () => new Date(),
    isDatabaseConfigured,
  });
  const base = { ...health, release: releaseStamp() };
  const body =
    request.nextUrl.searchParams.get("check") === "db"
      ? { ...base, databaseConnection: await databaseCheck() }
      : base;

  return NextResponse.json(body, {
    headers: { "Cache-Control": "no-store" },
  });
}
