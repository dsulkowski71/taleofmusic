import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured } from "@/config/env.server";
import { parseQuery, searchParamsSchema, SUGGESTION_LIMIT } from "@/features/search/query";
import { getDb } from "@/server/db/client";
import { clientKey, searchRateLimiter } from "@/server/search/rate-limit";
import { searchGrouped } from "@/server/search/search-service";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

/**
 * Suggestions for the search box (debounced in the browser): the best few published results of
 * each kind. Read-only, rate limited, and limited in query length, words and results.
 */
export async function GET(request: NextRequest) {
  const limited = searchRateLimiter.take(clientKey(request.headers));
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many searches. Try again in a moment." },
      { status: 429, headers: { ...headers, "Retry-After": String(limited.retryAfterSeconds) } },
    );
  }
  const params = searchParamsSchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  const query = parseQuery(params.q);
  if (!query) return NextResponse.json({ groups: [] }, { headers });
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Search is not available right now." },
      { status: 503, headers },
    );
  }
  try {
    const result = await searchGrouped(getDb(), query, SUGGESTION_LIMIT);
    return NextResponse.json(
      {
        groups: result.groups.map((group) => ({
          kind: group.kind,
          total: group.total,
          hits: group.hits.map(({ kind, href, title, subtitle }) => ({
            kind,
            href,
            title,
            subtitle,
          })),
        })),
      },
      { headers },
    );
  } catch (error) {
    console.error("[api/search] failed", error);
    return NextResponse.json({ error: "Search failed. Try again." }, { status: 500, headers });
  }
}
