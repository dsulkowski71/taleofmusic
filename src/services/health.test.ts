import { describe, expect, it } from "vitest";
import { getHealthStatus } from "@/services/health";

describe("getHealthStatus", () => {
  const baseDeps = {
    version: "0.1.0",
    uptimeSeconds: () => 42.9,
    now: () => new Date("2026-01-01T00:00:00.000Z"),
  };

  it("reports ok with version, rounded uptime and timestamp", () => {
    const health = getHealthStatus({ ...baseDeps, isDatabaseConfigured: () => false });
    expect(health).toEqual({
      status: "ok",
      version: "0.1.0",
      uptimeSeconds: 42,
      timestamp: "2026-01-01T00:00:00.000Z",
      checks: { database: "not_configured" },
    });
  });

  it("reports when the database is configured", () => {
    const health = getHealthStatus({ ...baseDeps, isDatabaseConfigured: () => true });
    expect(health.checks.database).toBe("configured");
  });
});
