import { sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured } from "@/config/env.server";
import { getDb } from "@/server/db/client";
import { getHealthStatus } from "@/services/health";
import packageJson from "../../../../package.json";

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
    const code = (error as { code?: string }).code;
    const message = error instanceof Error ? error.message : "";
    return `error: ${code ?? message.replace(/\S+@\S+|postgres\S*/g, "…").slice(0, 80)}`;
  }
}

export async function GET(request: NextRequest) {
  const health = getHealthStatus({
    version: packageJson.version,
    uptimeSeconds: () => process.uptime(),
    now: () => new Date(),
    isDatabaseConfigured,
  });
  const body =
    request.nextUrl.searchParams.get("check") === "db"
      ? { ...health, databaseConnection: await databaseCheck() }
      : health;

  return NextResponse.json(body, {
    headers: { "Cache-Control": "no-store" },
  });
}
