import { Disc3 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { isDatabaseConfigured } from "@/config/env.server";
import { playQueue, setDetail, SetRow } from "@/features/dj-sets/components/set-row";
import { Pagination } from "@/components/layout/pagination";
import { PUBLIC_PAGE_SIZE, pagePath, parsePageParam } from "@/lib/paging/page-param";
import { buildMetadata } from "@/lib/seo/metadata";
import { getDb } from "@/server/db/client";
import { hasIndexableSets, listPublishedSets } from "@/server/sets/public-sets";

export const dynamic = "force-dynamic";

const DESCRIPTION =
  "Recorded DJ sets from clubs and festivals, each with its tracklist and where to listen.";

const loadSets = cache(async (page: number) => {
  if (!isDatabaseConfigured()) return { sets: [], hasMore: false, indexable: false };
  const db = getDb();
  const [sets, indexable] = await Promise.all([
    listPublishedSets(db, PUBLIC_PAGE_SIZE + 1, (page - 1) * PUBLIC_PAGE_SIZE),
    hasIndexableSets(db),
  ]);
  return {
    sets: sets.slice(0, PUBLIC_PAGE_SIZE),
    hasMore: sets.length > PUBLIC_PAGE_SIZE,
    indexable,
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
  const { sets, hasMore } = await loadSets(page);
  const queue = playQueue(sets);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader title="DJ Sets" description={DESCRIPTION} />
      {sets.length === 0 ? (
        <EmptyState
          className="mt-10"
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
        <section aria-label="Latest DJ sets" className="mt-8">
          <ol className="overflow-hidden rounded-2xl border border-border bg-card px-3 sm:px-5">
            {sets.map((set) => (
              <li key={set.slug} className="border-b border-border last:border-0">
                <SetRow set={set} queue={queue} detail={setDetail(set)} />
              </li>
            ))}
          </ol>
        </section>
      )}
      <Pagination base="/sets" page={page} hasMore={hasMore} />
    </div>
  );
}
