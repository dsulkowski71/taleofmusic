import { Newspaper } from "lucide-react";
import type { Metadata } from "next";
import { cache } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Pagination } from "@/components/layout/pagination";
import { isDatabaseConfigured } from "@/config/env.server";
import { NewsCard } from "@/features/news/components/news-card";
import { pagePath, parsePageParam } from "@/lib/paging/page-param";
import { buildMetadata } from "@/lib/seo/metadata";
import { getDb } from "@/server/db/client";
import { listPublishedNews } from "@/server/news/news";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;
const DESCRIPTION =
  "Electronic music news: festival line-ups, new DJ sets, radio shows and track IDs worth knowing.";

const load = cache(async (page: number) => {
  if (!isDatabaseConfigured()) return { items: [], hasMore: false };
  const rows = await listPublishedNews(getDb(), PAGE_SIZE + 1, (page - 1) * PAGE_SIZE);
  return { items: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
});

type Props = { searchParams: Promise<{ page?: string | string[] }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = parsePageParam((await searchParams).page);
  const { items } = await load(page);
  return buildMetadata({
    title: "Electronic Music News",
    description: DESCRIPTION,
    path: pagePath("/news", page),
    noIndex: items.length === 0 || page > 1,
    follow: true,
  });
}

export default async function NewsPage({ searchParams }: Props) {
  const page = parsePageParam((await searchParams).page);
  const { items, hasMore } = await load(page);
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6 sm:pt-16">
      <PageHeader title="News" description={DESCRIPTION} />
      {items.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Newspaper}
          title="No news yet"
          description="Articles appear here as soon as the editors publish them."
        />
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <NewsCard key={item.id} item={item} headingLevel={2} />
          ))}
        </div>
      )}
      <Pagination base="/news" page={page} hasMore={hasMore} />
    </div>
  );
}
