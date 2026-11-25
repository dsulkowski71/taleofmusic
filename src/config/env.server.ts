import "server-only";
import { z } from "zod";
import { emptyToUndefined } from "@/config/env";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /**
   * PostgreSQL on the SEOHOST server: postgresql://user:password@localhost:5432/dbname.
   * Optional until the database is connected.
   */
  DATABASE_URL: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^postgres(ql)?:\/\/.+/, "Must be a postgresql:// URL.")
      .optional(),
  ),
  /** Optional YouTube Data API key. Without it, imports get only the title and thumbnail. */
  YOUTUBE_API_KEY: z.preprocess(emptyToUndefined, z.string().min(20).optional()),
  /**
   * Editor access (until user accounts exist). Both must be set, or the editor is switched off.
   * The password must be long: the editor can publish to the site.
   */
  ADMIN_USERNAME: z.preprocess(emptyToUndefined, z.string().min(3).max(64).optional()),
  ADMIN_PASSWORD: z.preprocess(emptyToUndefined, z.string().min(16).max(256).optional()),
  /** "false" turns off fetching metadata from platforms (the editor then starts empty). */
  SET_IMPORT_FETCH_ENABLED: z.preprocess(
    emptyToUndefined,
    z
      .enum(["true", "false"])
      .default("true")
      .transform((value) => value === "true"),
  ),
  /**
   * Multiplies the per-client form and search limits. Keep 1 in production; automated tests
   * (all requests from one address) use a higher value.
   */
  RATE_LIMIT_SCALE: z.preprocess(emptyToUndefined, z.coerce.number().min(1).max(1000).default(1)),
  /** Secret for /api/maintenance (daily cron). Unset = the endpoint is off. */
  MAINTENANCE_TOKEN: z.preprocess(emptyToUndefined, z.string().min(24).max(256).optional()),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/** Validates server-only environment variables. Never import this file from client components. */
export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    // Never print the values themselves — they may contain passwords.
    const fields = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid server environment variables: ${fields}`);
  }
  return result.data;
}

export const serverEnv = parseServerEnv({
  NODE_ENV: process.env.NODE_ENV,
  DATABASE_URL: process.env.DATABASE_URL,
  YOUTUBE_API_KEY: process.env.YOUTUBE_API_KEY,
  ADMIN_USERNAME: process.env.ADMIN_USERNAME,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  SET_IMPORT_FETCH_ENABLED: process.env.SET_IMPORT_FETCH_ENABLED,
  RATE_LIMIT_SCALE: process.env.RATE_LIMIT_SCALE,
  MAINTENANCE_TOKEN: process.env.MAINTENANCE_TOKEN,
});

/** True when the database connection string is set. */
export function isDatabaseConfigured(): boolean {
  return Boolean(serverEnv.DATABASE_URL);
}
