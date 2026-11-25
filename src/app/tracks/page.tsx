import { Music2 } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { cache } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { isDatabaseConfigured } from "@/config/env.server";
import { Pagination } from "@/components/layout/pagination";
import { PUBLIC_PAGE_SIZE, pagePath, parsePageParam } from "@/lib/paging/page-param";
import { buildMetadata } from "@/lib/seo/metadata";
import { listIndexableTracks, listPublicTracks } from "@/server/catalog/tracks";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const DESCRIPTION = "Tracks and versions, and the DJ sets they were played in.";

const loadTracks = cache(async (page: number) => {
  if (!isDatabaseConfigured()) return { tracks: [], hasMore: false, indexable: false };
  const db = getDb();
  const [tracks, indexable] = await Promise.all([
    listPublicTracks(db, PUBLIC_PAGE_SIZE + 1, (page - 1) * PUBLIC_PAGE_SIZE),
    listIndexableTracks(db).then((list) => list.length > 0),
  ]);
  return {
    tracks: tracks.slice(0, PUBLIC_PAGE_SIZE),
    hasMore: tracks.length > PUBLIC_PAGE_SIZE,
    indexable,
  };
});

// Indexed only once at least one track page is good enough to be indexed.
type Props = { searchParams: Promise<{ page?: string | string[] }> };

// Later pages are reachable (follow) but not indexed: page 1 is the list's canonical entry.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = parsePageParam((await searchParams).page);
  const { indexable } = await loadTracks(page);
  return buildMetadata({
    title: "Tracks Played in DJ Sets",
    description: DESCRIPTION,
    path: pagePath("/tracks", page),
    noIndex: !indexable || page > 1,
    follow: true,
  });
}

export default async function TracksPage({ searchParams }: Props) {
  const page = parsePageParam((await searchParams).page);
  const { tracks, hasMore } = await loadTracks(page);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader title="Tracks" description={DESCRIPTION} />
      {tracks.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Music2}
          title="No tracks yet"
          description="Track pages are created when a track in a published set's tracklist is verified."
          action={
            <Button asChild>
              <Link href="/sets">Browse DJ sets</Link>
            </Button>
          }
        />
      ) : (
        <ul
          aria-label="Tracks"
          className="mt-8 max-w-4xl divide-y divide-border border-y border-border"
        >
          {tracks.map((track) => (
            <li key={track.slug} className="flex items-baseline justify-between gap-4 py-3">
              <span className="min-w-0">
                {track.artists ? <span className="font-semibold">{track.artists} – </span> : null}
                <Link
                  href={`/tracks/${track.slug}` as Route}
                  className="hover:text-primary hover:underline"
                >
                  {track.title}
                </Link>
                {track.version ? (
                  <span className="text-muted-foreground"> ({track.version})</span>
                ) : null}
              </span>
              <span className="tabular shrink-0 text-sm text-muted-foreground">
                {track.plays} {track.plays === 1 ? "set" : "sets"}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Pagination base="/tracks" page={page} hasMore={hasMore} />
    </div>
  );
}
