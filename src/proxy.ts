import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/config/env.server";
import { checkAdminAuthorization } from "@/server/admin/basic-auth";

/** Same name as in server/auth/session.ts (kept here so the proxy doesn't load the database). */
const SESSION_COOKIE = "tom_session";

/**
 * Protects the editor (/admin): HTTP Basic authentication with the editor password, or a session
 * of an account whose admin role is then checked on the server.
 * Runs on the Node.js runtime (Next.js 16 proxy). Pages and actions check again (requireAdmin).
 */
export function proxy(request: NextRequest) {
  const result = checkAdminAuthorization(request.headers.get("authorization"), {
    username: serverEnv.ADMIN_USERNAME,
    password: serverEnv.ADMIN_PASSWORD,
  });

  const privateHeaders = {
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
  };

  // A signed-in account may be an admin: the pages check its role in the database.
  // "?login=1" (sent by the panel when the account isn't an editor) always asks for the password.
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  const askPassword = request.nextUrl.searchParams.has("login");
  if (result !== "granted" && hasSession && !askPassword) {
    const response = NextResponse.next();
    for (const [key, value] of Object.entries(privateHeaders)) response.headers.set(key, value);
    return response;
  }
  if (result === "disabled") {
    return new NextResponse("Not found", { status: 404, headers: privateHeaders });
  }
  if (result === "denied" || (askPassword && result !== "granted")) {
    return new NextResponse("Sign-in required", {
      status: 401,
      headers: {
        ...privateHeaders,
        "WWW-Authenticate": 'Basic realm="TALEOFMUSIC editor", charset="UTF-8"',
      },
    });
  }

  const response = NextResponse.next();
  for (const [key, value] of Object.entries(privateHeaders)) response.headers.set(key, value);
  return response;
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
