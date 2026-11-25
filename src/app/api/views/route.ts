import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured } from "@/config/env.server";
import { siteConfig } from "@/config/site";
import { viewLimiter } from "@/server/community/rate-limits";
import { getDb } from "@/server/db/client";
import { recordSetView } from "@/server/engagement/engagement";
import { clientKey } from "@/server/search/rate-limit";

export const dynamic = "force-dynamic";

const done = () =>
  new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/**
 * One play of a set page, sent by the page itself after the visitor stayed a few seconds.
 * Always answers 204, so the response says nothing about what was counted.
 */
export async function POST(request: NextRequest) {
  // Only from our own pages.
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(siteConfig.url).origin && origin !== request.nextUrl.origin) {
    return done();
  }
  const address = clientKey(request.headers);
  if (!isDatabaseConfigured() || !viewLimiter.take(address).ok) return done();
  let setId = "";
  try {
    const body = (await request.text()).slice(0, 200);
    setId = String((JSON.parse(body) as { setId?: unknown }).setId ?? "");
  } catch {
    return done();
  }
  try {
    await recordSetView(getDb(), {
      setId,
      address,
      userAgent: request.headers.get("user-agent"),
    });
  } catch (error) {
    console.error("[views] could not record a view", error);
  }
  return done();
}
