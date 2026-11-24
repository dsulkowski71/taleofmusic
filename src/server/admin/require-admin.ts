import "server-only";
import { headers } from "next/headers";
import { serverEnv } from "@/config/env.server";
import { AppError } from "@/lib/errors";
import { checkAdminAuthorization } from "@/server/admin/basic-auth";

/**
 * Second line of defence behind src/proxy.ts: every admin page and server action
 * checks the credentials again, so a proxy misconfiguration can't open the editor.
 */
export async function requireAdmin(): Promise<void> {
  const result = checkAdminAuthorization((await headers()).get("authorization"), {
    username: serverEnv.ADMIN_USERNAME,
    password: serverEnv.ADMIN_PASSWORD,
  });
  if (result === "disabled") throw new AppError("NOT_FOUND", "Not found.");
  if (result !== "granted") throw new AppError("UNAUTHORIZED", "Sign-in required.");
}
