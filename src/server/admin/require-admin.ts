import "server-only";
import { headers } from "next/headers";
import { serverEnv } from "@/config/env.server";
import { AppError } from "@/lib/errors";
import { checkAdminAuthorization } from "@/server/admin/basic-auth";
import type { AuditActor } from "@/server/admin/audit";
import { getCurrentUser } from "@/server/auth/session";

/**
 * Second line of defence behind src/proxy.ts: every admin page and server action checks access
 * again on the server. Access: the editor password, or a signed-in account whose role in the
 * database is "admin". Nothing the browser sends can grant the role.
 */
export async function getAdmin(): Promise<AuditActor | null> {
  const editor = checkAdminAuthorization((await headers()).get("authorization"), {
    username: serverEnv.ADMIN_USERNAME,
    password: serverEnv.ADMIN_PASSWORD,
  });
  if (editor === "granted") return { userId: null, role: "admin", name: "Editor" };
  const user = await getCurrentUser();
  if (user?.role === "admin") return { userId: user.id, role: "admin", name: user.displayName };
  return null;
}

export async function requireAdmin(): Promise<AuditActor> {
  const admin = await getAdmin();
  if (!admin) throw new AppError("NOT_FOUND", "Not found.");
  return admin;
}
