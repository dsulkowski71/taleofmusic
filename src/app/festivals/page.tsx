import { Tent } from "lucide-react";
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
import { listIndexableFestivals, listPublicFestivals } from "@/server/catalog/occasion-pages";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const DESCRIPTION = "Festivals and their yearly editions, with the sets recorded on each stage.";

const loadFestivals = cache(async (page: number) => {
  if (!isDatabaseConfigured()) return { festivals: [], hasMore: false, indexable: false };
  const db = getDb();
  const [festivals, indexable] = await Promise.all([
    listPublicFestivals(db, PUBLIC_PAGE_SIZE + 1, (page - 1) * PUBLIC_PAGE_SIZE),
    listIndexableFestivals(db).then((list) => list.length > 0),
  ]);
  return {
    festivals: festivals.slice(0, PUBLIC_PAGE_SIZE),
    hasMore: festivals.length > PUBLIC_PAGE_SIZE,
    indexable,
  };
});

// Not indexed until at least one festival page is good enough to be indexed.
type Props = { searchParams: Promise<{ page?: string | string[] }> };

// Later pages are reachable (follow) but not indexed: page 1 is the list's canonical entry.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = parsePageParam((await searchParams).page);
  const { indexable } = await loadFestivals(page);
  return buildMetadata({
    title: "Electronic Music Festivals",
    description: DESCRIPTION,
    path: pagePath("/festivals", page),
    noIndex: !indexable || page > 1,
    follow: true,
  });
}

export default async function FestivalsPage({ searchParams }: Props) {
  const page = parsePageParam((await searchParams).page);
  const { festivals, hasMore } = await loadFestivals(page);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader title="Festivals" description={DESCRIPTION} />
      {festivals.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Tent}
          title="No festivals yet"
          description="Festival pages are created from published sets recorded at them. Add a festival set to get it listed."
          action={
            <Button asChild>
              <Link href="/sets/new">Add a DJ set</Link>
            </Button>
          }
        />
      ) : (
        <ul aria-label="Festivals" className="mt-8 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {festivals.map((festival) => (
            <li
              key={festival.slug}
              className="flex items-baseline justify-between gap-4 border-b border-border py-3"
            >
              <Link
                href={`/festivals/${festival.slug}` as Route}
                className="font-semibold hover:text-primary"
              >
                {festival.name}
              </Link>
              <span className="tabular shrink-0 text-sm text-muted-foreground">
                {festival.editions} {festival.editions === 1 ? "edition" : "editions"}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Pagination base="/festivals" page={page} hasMore={hasMore} />
    </div>
  );
}
