import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured } from "@/config/env.server";
import { siteConfig } from "@/config/site";
import { voteLimiter } from "@/server/community/rate-limits";
import { getDb } from "@/server/db/client";
import { recordIdRequest } from "@/server/engagement/engagement";
import { clientKey } from "@/server/search/rate-limit";

export const dynamic = "force-dynamic";

const answer = (asks: number | null) =>
  NextResponse.json({ asks }, { headers: { "Cache-Control": "no-store" } });

/** "I want to know this track too" on an ID: adds the visitor to the people asking. */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin) {
    let originHost = "";
    try {
      originHost = new URL(origin).host;
    } catch {
      return answer(null);
    }
    const allowed = [
      new URL(siteConfig.url).host,
      request.headers.get("x-forwarded-host"),
      request.headers.get("host"),
    ];
    if (!allowed.includes(originHost)) return answer(null);
  }
  const address = clientKey(request.headers);
  if (!isDatabaseConfigured() || !voteLimiter.take(address).ok) return answer(null);
  let setId = "";
  let position = 0;
  try {
    const body = JSON.parse((await request.text()).slice(0, 300)) as {
      setId?: unknown;
      position?: unknown;
    };
    setId = String(body.setId ?? "");
    position = Number(body.position);
  } catch {
    return answer(null);
  }
  try {
    const result = await recordIdRequest(getDb(), {
      setId,
      position,
      address,
      userAgent: request.headers.get("user-agent"),
    });
    return answer(result.status === "ignored" ? null : result.asks);
  } catch (error) {
    console.error("[id-requests] could not record a request", error);
    return answer(null);
  }
}
