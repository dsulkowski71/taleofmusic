import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured } from "@/config/env.server";
import { siteConfig } from "@/config/site";
import { getDb } from "@/server/db/client";
import { recordMomentPlay } from "@/server/engagement/engagement";
import { clientKey } from "@/server/search/rate-limit";

export const dynamic = "force-dynamic";

const done = () =>
  new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/** A listen to a track inside a set (feeds "Popular this week"). Always answers 204. */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin) {
    let host = "";
    try {
      host = new URL(origin).host;
    } catch {
      return done();
    }
    const allowed = [
      new URL(siteConfig.url).host,
      request.headers.get("x-forwarded-host"),
      request.headers.get("host"),
    ];
    if (!allowed.includes(host)) return done();
  }
  if (!isDatabaseConfigured()) return done();
  try {
    const body = JSON.parse((await request.text()).slice(0, 300)) as {
      slug?: unknown;
      seconds?: unknown;
    };
    await recordMomentPlay(getDb(), {
      slug: String(body.slug ?? ""),
      seconds: Number(body.seconds),
      address: clientKey(request.headers),
      userAgent: request.headers.get("user-agent"),
    });
  } catch (error) {
    console.error("[plays] could not record a play", error);
  }
  return done();
}
