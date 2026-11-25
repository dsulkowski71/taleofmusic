import { CalendarDays } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { cache } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { isDatabaseConfigured } from "@/config/env.server";
import { formatDay } from "@/features/occasions/components/occasion-set-list";
import { Pagination } from "@/components/layout/pagination";
import { PUBLIC_PAGE_SIZE, pagePath, parsePageParam } from "@/lib/paging/page-param";
import { buildMetadata } from "@/lib/seo/metadata";
import { listIndexableEvents, listPublicEvents } from "@/server/catalog/occasion-pages";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const DESCRIPTION = "Club nights, concerts and shows, with the DJ sets recorded there.";

const loadEvents = cache(async (page: number) => {
  if (!isDatabaseConfigured()) return { events: [], hasMore: false, indexable: false };
  const db = getDb();
  const [events, indexable] = await Promise.all([
    listPublicEvents(db, PUBLIC_PAGE_SIZE + 1, (page - 1) * PUBLIC_PAGE_SIZE),
    listIndexableEvents(db).then((list) => list.length > 0),
  ]);
  return {
    events: events.slice(0, PUBLIC_PAGE_SIZE),
    hasMore: events.length > PUBLIC_PAGE_SIZE,
    indexable,
  };
});

type Props = { searchParams: Promise<{ page?: string | string[] }> };

// Later pages are reachable (follow) but not indexed: page 1 is the list's canonical entry.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = parsePageParam((await searchParams).page);
  const { indexable } = await loadEvents(page);
  return buildMetadata({
    title: "Club Nights and Events",
    description: DESCRIPTION,
    path: pagePath("/events", page),
    noIndex: !indexable || page > 1,
    follow: true,
  });
}

export default async function EventsPage({ searchParams }: Props) {
  const page = parsePageParam((await searchParams).page);
  const { events, hasMore } = await loadEvents(page);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader title="Events" description={DESCRIPTION} />
      {events.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={CalendarDays}
          title="No events yet"
          description="Event pages are created from published sets recorded at them."
          action={
            <Button asChild>
              <Link href="/sets/new">Add a DJ set</Link>
            </Button>
          }
        />
      ) : (
        <ul
          aria-label="Events"
          className="mt-8 max-w-4xl divide-y divide-border border-y border-border"
        >
          {events.map((event) => (
            <li
              key={event.slug}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
            >
              <span className="min-w-0">
                <Link
                  href={`/events/${event.slug}` as Route}
                  className="font-semibold hover:text-primary"
                >
                  {event.name}
                </Link>
                {event.venue ? (
                  <span className="block text-sm text-muted-foreground">
                    {[event.venue, event.city].filter(Boolean).join(", ")}
                  </span>
                ) : null}
              </span>
              {event.startsOn ? (
                <time dateTime={event.startsOn} className="tabular text-sm text-muted-foreground">
                  {formatDay(event.startsOn)}
                </time>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <Pagination base="/events" page={page} hasMore={hasMore} />
    </div>
  );
}
