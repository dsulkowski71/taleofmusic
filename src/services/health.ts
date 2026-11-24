export type HealthStatus = {
  status: "ok";
  version: string;
  uptimeSeconds: number;
  timestamp: string;
  checks: {
    database: "configured" | "not_configured";
  };
};

type HealthDeps = {
  version: string;
  uptimeSeconds: () => number;
  now: () => Date;
  isDatabaseConfigured: () => boolean;
};

/**
 * Builds the health report used by /api/health (uptime monitoring and deploy checks).
 * Dependencies are injected so the logic is testable without a running server.
 * Never includes secrets or environment values.
 */
export function getHealthStatus(deps: HealthDeps): HealthStatus {
  return {
    status: "ok",
    version: deps.version,
    uptimeSeconds: Math.floor(deps.uptimeSeconds()),
    timestamp: deps.now().toISOString(),
    checks: {
      database: deps.isDatabaseConfigured() ? "configured" : "not_configured",
    },
  };
}
