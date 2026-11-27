import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { serverEnv } from "@/config/env.server";
import { getDb } from "@/server/db/client";
import { watchSources } from "@/server/db/schema";
import { ListingError, resolveYoutubeChannel, usernameFrom } from "@/server/discovery/listing";
import { SOURCE_KINDS } from "@/server/discovery/rules";
import { hasMaintenanceToken } from "@/server/maintenance/token";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  autoPublish: z.boolean().default(true),
  sources: z
    .array(
      z.object({
        url: z.url({ protocol: /^https$/ }),
        kind: z.enum(SOURCE_KINDS.map((k) => k.value) as [string, ...string[]]),
        label: z.string().trim().min(1).max(200),
      }),
    )
    .max(40),
});

/**
 * Adds watched channels in bulk (maintenance token only): each link is checked — a YouTube
 * handle must exist — and the answer says, per link, whether it was added, already there or why
 * not. Found sets follow with the hourly run.
 */
export async function POST(request: NextRequest) {
  if (!hasMaintenanceToken(request)) return new NextResponse("Not found", { status: 404 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.message }, { status: 400 });
  const db = getDb();
  const results: { url: string; result: string }[] = [];
  for (const source of parsed.data.sources) {
    const host = new URL(source.url).hostname.replace(/^(www|m)\./, "");
    const platform =
      host === "youtube.com"
        ? "youtube"
        : host === "mixcloud.com"
          ? "mixcloud"
          : host === "soundcloud.com"
            ? "soundcloud"
            : null;
    if (!platform) {
      results.push({ url: source.url, result: "not YouTube, Mixcloud or SoundCloud" });
      continue;
    }
    try {
      const handle =
        platform === "youtube"
          ? await resolveYoutubeChannel(source.url, { youtubeApiKey: serverEnv.YOUTUBE_API_KEY })
          : usernameFrom(source.url, platform === "mixcloud" ? "mixcloud.com" : "soundcloud.com");
      const inserted = await db
        .insert(watchSources)
        .values({
          platform,
          handle,
          label: source.label,
          kind: source.kind,
          autoPublish: parsed.data.autoPublish,
        })
        .onConflictDoNothing()
        .returning({ id: watchSources.id });
      results.push({ url: source.url, result: inserted.length ? "added" : "already watched" });
    } catch (error) {
      results.push({
        url: source.url,
        result: error instanceof ListingError ? error.message : "couldn't be checked",
      });
    }
  }
  return NextResponse.json({ results });
}
