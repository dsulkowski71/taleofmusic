import { Disc3 } from "lucide-react";
import { EmbedNotice } from "@/features/player/embed-notice";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { cache } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { isDatabaseConfigured } from "@/config/env.server";
import { playQueue, setDetail, SetRow } from "@/features/dj-sets/components/set-row";
import { Pagination } from "@/components/layout/pagination";
import { PUBLIC_PAGE_SIZE, pagePath, parsePageParam } from "@/lib/paging/page-param";
import { buildMetadata } from "@/lib/seo/metadata";
import type { DjSetSummary } from "@/features/dj-sets/types";
import { IdBoard } from "@/features/home/components/id-board";
import { SetTile, Shelf } from "@/features/home/components/set-tile";
import { loadCharts } from "@/server/charts/charts";
import { idBoard, type IdCard } from "@/server/community/id-board";
import { getDb } from "@/server/db/client";
import { genreCounts, type GenreCount } from "@/server/genres/genres";
import { hasIndexableSets, listPublishedSets } from "@/server/sets/public-sets";

export const dynamic = "force-dynamic";

const DESCRIPTION =
  "Recorded DJ sets from clubs and festivals, each with its tracklist and where to listen.";

const loadSets = cache(async (page: number) => {
  const empty = {
    sets: [] as DjSetSummary[],
    hasMore: false,
    indexable: false,
    genres: [] as GenreCount[],
    mostPlayed: [] as DjSetSummary[],
    ids: [] as IdCard[],
  };
  if (!isDatabaseConfigured()) return empty;
  const db = getDb();
  const first = page === 1;
  const [sets, indexable, genres, charts, ids] = await Promise.all([
    listPublishedSets(db, PUBLIC_PAGE_SIZE + 1, (page - 1) * PUBLIC_PAGE_SIZE),
    hasIndexableSets(db),
    genreCounts(db),
    first ? loadCharts(db, 6) : Promise.resolve(null),
    first ? idBoard(db, 6) : Promise.resolve(null),
  ]);
  return {
    sets: sets.slice(0, PUBLIC_PAGE_SIZE),
    hasMore: sets.length > PUBLIC_PAGE_SIZE,
    indexable,
    genres,
    mostPlayed: (charts?.viewedSets ?? []).flatMap((s) => (s.summary ? [s.summary] : [])),
    ids: ids?.cards ?? [],
  };
});

// The list is indexed only once at least one set page is good enough to be indexed.
type Props = { searchParams: Promise<{ page?: string | string[] }> };

// Later pages are reachable (follow) but not indexed: page 1 is the list's canonical entry.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = parsePageParam((await searchParams).page);
  const { indexable } = await loadSets(page);
  return buildMetadata({
    title: "DJ Sets with Tracklists",
    description: DESCRIPTION,
    path: pagePath("/sets", page),
    noIndex: !indexable || page > 1,
    follow: true,
  });
}

export default async function SetsPage({ searchParams }: Props) {
  const page = parsePageParam((await searchParams).page);
  const { sets, hasMore, genres, mostPlayed, ids } = await loadSets(page);
  const queue = playQueue(sets);

  return (
    <div className="mx-auto max-w-[1400px] space-y-10 px-4 pt-8 pb-16 sm:px-6 sm:pt-10">
      <h1 className="sr-only">DJ Sets</h1>

      {genres.length > 0 ? (
        <nav aria-label="Genres">
          <ul className="flex flex-wrap gap-2">
            {genres.map((genre) => (
              <li key={genre.slug}>
                <Link
                  href={`/genres/${genre.slug}` as Route}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-black px-4 text-sm font-semibold text-white hover:bg-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  {genre.name}
                  <span className="tabular font-normal text-white/70">{genre.sets}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {mostPlayed.length > 0 ? (
        <Shelf id="played-heading" title="Most played sets" href={"/charts" as Route}>
          {mostPlayed.map((set) => (
            <SetTile key={set.slug} set={set} />
          ))}
        </Shelf>
      ) : null}

      {sets.length === 0 ? (
        <EmptyState
          icon={Disc3}
          title="No DJ sets published yet"
          description="Sets appear here once they're added and their tracklist is checked. Paste a YouTube, SoundCloud or Mixcloud link to add one."
          action={
            <Button asChild>
              <Link href="/sets/new">Add a DJ set</Link>
            </Button>
          }
        />
      ) : (
        <section aria-labelledby="all-sets-heading">
          <h2 id="all-sets-heading" className="text-xl font-bold sm:text-2xl">
            {page === 1 ? "Latest sets" : `Latest sets, page ${page}`}
          </h2>
          <EmbedNotice className="mt-1" />
          <ol className="mt-4 overflow-hidden rounded-2xl border border-border bg-card px-3 sm:px-5">
            {sets.map((set) => (
              <li key={set.slug} className="border-b border-border last:border-0">
                <SetRow set={set} queue={queue} detail={setDetail(set)} />
              </li>
            ))}
          </ol>
          <Pagination base="/sets" page={page} hasMore={hasMore} />
        </section>
      )}

      {ids.length > 0 ? <IdBoard cards={ids} /> : null}
    </div>
  );
}
