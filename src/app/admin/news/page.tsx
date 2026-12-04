import { Newspaper } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { newsDate } from "@/features/news/components/news-card";
import { getDb } from "@/server/db/client";
import { listAllNews } from "@/server/news/news";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ msg?: string }> };

/** Every news article: drafts first, then published. */
export default async function AdminNewsPage({ searchParams }: Props) {
  const { msg } = await searchParams;
  const items = await listAllNews(getDb());
  return (
    <>
      <PageHeader title="News" description="Write, publish and edit the articles on /news." />
      {msg ? (
        <p
          role="status"
          className="mt-4 rounded-md border border-border bg-muted px-4 py-2 text-sm"
        >
          {msg}
        </p>
      ) : null}
      <Link
        href={"/admin/news/new" as Route}
        className="mt-6 inline-flex rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
      >
        Write an article
      </Link>
      {items === null ? (
        <p className="mt-6 text-sm">
          News needs a database update: open{" "}
          <Link href="/admin/system" className="underline">
            System
          </Link>{" "}
          and apply the pending update.
        </p>
      ) : items.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Newspaper}
          title="No articles yet"
          description="Write the first one: it stays a draft until you publish it."
        />
      ) : (
        <ul aria-label="Articles" className="mt-6 divide-y divide-border border-y border-border">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-3 py-3">
              <Link
                href={`/admin/news/${item.id}` as Route}
                className="font-semibold hover:text-primary"
              >
                {item.title}
              </Link>
              <span className="text-sm text-muted-foreground">
                {item.status === "published" && item.publishedAt
                  ? `Published ${newsDate.format(item.publishedAt)}`
                  : "Draft"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
