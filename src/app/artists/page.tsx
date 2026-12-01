import { Users } from "lucide-react";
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
import { listIndexableArtists, listPublicArtists } from "@/server/catalog/artists";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const DESCRIPTION = "DJs and producers, with every set they played and every track linked to them.";

const loadArtists = cache(async (page: number) => {
  if (!isDatabaseConfigured()) return { artists: [], hasMore: false, indexable: false };
  const db = getDb();
  const [artists, indexable] = await Promise.all([
    listPublicArtists(db, PUBLIC_PAGE_SIZE + 1, (page - 1) * PUBLIC_PAGE_SIZE),
    listIndexableArtists(db).then((list) => list.length > 0),
  ]);
  return {
    artists: artists.slice(0, PUBLIC_PAGE_SIZE),
    hasMore: artists.length > PUBLIC_PAGE_SIZE,
    indexable,
  };
});

// Indexed only once at least one artist page is good enough to be indexed.
type Props = { searchParams: Promise<{ page?: string | string[] }> };

// Later pages are reachable (follow) but not indexed: page 1 is the list's canonical entry.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = parsePageParam((await searchParams).page);
  const { indexable } = await loadArtists(page);
  return buildMetadata({
    title: "DJs and Producers",
    description: DESCRIPTION,
    path: pagePath("/artists", page),
    noIndex: !indexable || page > 1,
    follow: true,
  });
}

export default async function ArtistsPage({ searchParams }: Props) {
  const page = parsePageParam((await searchParams).page);
  const { artists, hasMore } = await loadArtists(page);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader title="Artists" description={DESCRIPTION} />
      {artists.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Users}
          title="No artists yet"
          description="Artist pages are created from published DJ sets and their tracklists. Adding a set is the fastest way to get an artist listed."
          action={
            <Button asChild>
              <Link href="/sets/new">Add a DJ set</Link>
            </Button>
          }
        />
      ) : (
        <ul aria-label="Artists" className="mt-8 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {artists.map((artist) => (
            <li
              key={artist.slug}
              className="flex items-baseline justify-between gap-4 border-b border-border py-3"
            >
              <Link
                href={`/artists/${artist.slug}` as Route}
                className="font-semibold hover:text-primary"
              >
                {artist.name}
              </Link>
              <span className="tabular shrink-0 text-sm text-muted-foreground">
                {artist.sets > 0
                  ? `${artist.sets} ${artist.sets === 1 ? "set" : "sets"}`
                  : `${artist.plays} ${artist.plays === 1 ? "play" : "plays"}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Pagination base="/artists" page={page} hasMore={hasMore} />
    </div>
  );
}
