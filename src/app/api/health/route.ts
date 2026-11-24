import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/config/env.server";
import { getHealthStatus } from "@/services/health";
import packageJson from "../../../../package.json";

export const dynamic = "force-dynamic";

export function GET() {
  const health = getHealthStatus({
    version: packageJson.version,
    uptimeSeconds: () => process.uptime(),
    now: () => new Date(),
    isDatabaseConfigured,
  });

  return NextResponse.json(health, {
    headers: { "Cache-Control": "no-store" },
  });
}
