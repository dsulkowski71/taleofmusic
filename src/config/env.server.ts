import "server-only";
import { z } from "zod";
import { emptyToUndefined } from "@/config/env";

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /**
   * Connection string of the database on the SEOHOST server, e.g.
   * postgresql://user:password@localhost:5432/dbname or mysql://user:password@localhost:3306/dbname.
   * Optional until the database is connected.
   */
  DATABASE_URL: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^(postgres(ql)?|mysql|mariadb):\/\/.+/, "Must be a postgresql:// or mysql:// URL.")
      .optional(),
  ),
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
});

/** True when the database connection string is set. */
export function isDatabaseConfigured(): boolean {
  return Boolean(serverEnv.DATABASE_URL);
}
