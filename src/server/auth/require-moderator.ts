import "server-only";
import { headers } from "next/headers";
import { serverEnv } from "@/config/env.server";
import { AppError } from "@/lib/errors";
import { checkAdminAuthorization } from "@/server/admin/basic-auth";
import { canModerate, getCurrentUser } from "@/server/auth/session";

export type ModeratorActor = { userId: string | null; role: "moderator" | "admin"; name: string };

/**
 * Moderation is limited to accounts with the moderator or admin role, or the site editor signed
 * in with the editor password (treated as admin). Everyone else gets "not found".
 */
export async function getModerator(): Promise<ModeratorActor | null> {
  const user = await getCurrentUser();
  if (user && canModerate(user)) {
    return {
      userId: user.id,
      role: user.role === "admin" ? "admin" : "moderator",
      name: user.displayName,
    };
  }
  const editor = checkAdminAuthorization((await headers()).get("authorization"), {
    username: serverEnv.ADMIN_USERNAME,
    password: serverEnv.ADMIN_PASSWORD,
  });
  return editor === "granted" ? { userId: null, role: "admin", name: "Editor" } : null;
}

export async function requireModerator(): Promise<ModeratorActor> {
  const moderator = await getModerator();
  if (!moderator) throw new AppError("NOT_FOUND", "Not found.");
  return moderator;
}
