import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/config/env.server";
import { checkAdminAuthorization } from "@/server/admin/basic-auth";

/**
 * Protects the editor (/admin) with HTTP Basic authentication until user accounts exist.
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

  if (result === "disabled") {
    return new NextResponse("Not found", { status: 404, headers: privateHeaders });
  }
  if (result === "denied") {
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
