import { createHash, timingSafeEqual } from "node:crypto";

export type AdminCredentials = { username?: string; password?: string };
export type AdminAuthResult = "disabled" | "granted" | "denied";

const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();

/** Constant-time comparison (hashing first makes lengths equal). */
function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

/**
 * Checks an HTTP Basic `Authorization` header against the editor credentials.
 * "disabled" when no credentials are configured: the editor is then switched off entirely.
 */
export function checkAdminAuthorization(
  header: string | null | undefined,
  credentials: AdminCredentials,
): AdminAuthResult {
  if (!credentials.username || !credentials.password) return "disabled";
  if (!header?.startsWith("Basic ")) return "denied";

  let decoded: string;
  try {
    decoded = Buffer.from(header.slice(6).trim(), "base64").toString("utf8");
  } catch {
    return "denied";
  }
  const separator = decoded.indexOf(":");
  if (separator < 0) return "denied";
  const username = decoded.slice(0, separator);
  const password = decoded.slice(separator + 1);

  // Evaluate both comparisons so timing doesn't reveal which part was wrong.
  const userOk = safeEqual(username, credentials.username);
  const passOk = safeEqual(password, credentials.password);
  return userOk && passOk ? "granted" : "denied";
}
