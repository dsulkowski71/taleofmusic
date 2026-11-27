import { z } from "zod";
import type { TrackProposal } from "@/features/set-editor/tracklist-parser";
import { normalizeName } from "@/lib/text/normalize";
import { mixcloudAdapter } from "./adapters/mixcloud";
import { safeFetchJson, type Transport } from "./safe-fetch";
import type { SourceComment, SourceMetadata } from "./types";

/**
 * Many radio shows and sets are on YouTube without a tracklist, while the same recording on
 * Mixcloud has one (its "sections"). This finds that upload through Mixcloud's public search and
 * takes its tracklist — only when the names clearly match (same episode number, similar length).
 */

const searchSchema = z.object({
  data: z
    .array(
      z.object({
        url: z.url({ protocol: /^https$/ }),
        name: z.string().max(500),
        audio_length: z.number().int().nullable().optional(),
      }),
    )
    .default([]),
});

const NOISE =
  /\b(full|live|dj\s?set|set|mix|official|video|audio|hd|4k|episode|ep|guest|by|with|podcast|radio|show|residency|the|at|from|in)\b/g;

function words(value: string): Set<string> {
  return new Set(
    normalizeName(value.replace(/@\S+/g, " ").replace(/#(?=\d)/g, " "))
      .replace(NOISE, " ")
      .split(" ")
      .filter((w) => w.length > 1 && !/^(19|20)\d\d$/.test(w)),
  );
}

/** Numbers that aren't years: the episode number, if any. */
function episodeNumbers(value: string): string[] {
  return (value.match(/\b\d{1,4}\b/g) ?? [])
    .filter((n) => !/^(19|20)\d\d$/.test(n))
    .map((n) => String(Number(n)));
}

/**
 * How alike two titles are, 0–1, by their meaningful words. 0 when each has words of its own
 * (usually two different artists: "Joyhauser - ADE" and "Amber Broos - ADE").
 */
export function titleMatch(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared += 1;
  if (shared < x.size && shared < y.size) return 0;
  return shared / Math.min(x.size, y.size);
}

export function isSameRecording(
  youtube: { title: string; durationSeconds: number | null },
  mixcloud: { name: string; audio_length?: number | null },
): boolean {
  const numbersA = episodeNumbers(youtube.title);
  const numbersB = episodeNumbers(mixcloud.name);
  // An episode number on either side has to be on both.
  if (numbersA.length > 0 || numbersB.length > 0) {
    if (!numbersA.some((n) => numbersB.includes(n))) return false;
  }
  if (youtube.durationSeconds && mixcloud.audio_length) {
    const ratio = mixcloud.audio_length / youtube.durationSeconds;
    if (ratio < 0.85 || ratio > 1.15) return false;
  }
  return titleMatch(youtube.title, mixcloud.name) >= 0.75;
}

export async function mixcloudTwinTracklist(
  source: SourceMetadata,
  /** The importer's own tracklist picker (passed in to avoid a circular import). */
  pickTracklist: (
    source: SourceMetadata,
    comments: readonly SourceComment[],
  ) => { proposals: TrackProposal[] },
  deps: { transport?: Transport },
  /** Filled with what was searched and found, for diagnostics. */
  debug?: string[],
): Promise<{ url: string; proposals: TrackProposal[] } | null> {
  if (!source.title) return null;
  const query = [...words(source.title)].slice(0, 8).join(" ");
  if (!query) return null;
  const endpoint = new URL("https://api.mixcloud.com/search/");
  endpoint.searchParams.set("q", query);
  endpoint.searchParams.set("type", "cloudcast");
  endpoint.searchParams.set("limit", "10");
  const { status, json } = await safeFetchJson(endpoint.toString(), {
    allowedHosts: mixcloudAdapter.allowedHosts,
    transport: deps.transport,
  });
  debug?.push(`search "${query}" → ${status}`);
  if (status !== 200) return null;
  const parsed = searchSchema.safeParse(json);
  if (!parsed.success) {
    debug?.push("unexpected search answer");
    return null;
  }
  for (const candidate of parsed.data.data) {
    debug?.push(
      `${candidate.name} (${candidate.audio_length ?? "?"}s) → ${isSameRecording({ title: source.title, durationSeconds: source.durationSeconds }, candidate) ? "match" : "no"}`,
    );
    if (
      !isSameRecording({ title: source.title, durationSeconds: source.durationSeconds }, candidate)
    )
      continue;
    try {
      const twin = await mixcloudAdapter.fetchMetadata(new URL(candidate.url), {
        fetchOptions: { transport: deps.transport },
      });
      // Its tracklist: Mixcloud's own, or one in its description or comments.
      let proposals = twin.platformTracklist;
      if (proposals.length < 5) {
        const comments = await mixcloudAdapter.fetchComments!(
          new URL(candidate.url),
          { fetchOptions: { transport: deps.transport } },
          twin,
        ).catch(() => []);
        proposals = pickTracklist(twin, comments).proposals;
      }
      debug?.push(`${twin.canonicalUrl}: ${proposals.length} tracks`);
      if (proposals.length >= 5) return { url: twin.canonicalUrl, proposals };
    } catch {
      // Try the next one.
    }
  }
  return null;
}
