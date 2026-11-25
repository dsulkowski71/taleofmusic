import { SearchX } from "lucide-react";
import type { Route } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { isDatabaseConfigured } from "@/config/env.server";
import { SetCard } from "@/features/dj-sets/components/set-card";
import { Omnibox } from "@/features/search/components/omnibox";
import { SEARCH_MAX_LENGTH } from "@/features/search/omnibox-schema";
import {
  kindLabels,
  MAX_PAGE,
  MIN_QUERY_LENGTH,
  PAGE_SIZE,
  parseQuery,
  SEARCH_KINDS,
  searchHref,
  searchParamsSchema,
  type ParsedQuery,
  type SearchKind,
  type SearchParams,
} from "@/features/search/query";
import { buildMetadata } from "@/lib/seo/metadata";
import { cn } from "@/lib/utils";
import { getDb } from "@/server/db/client";
import { clientKey, searchRateLimiter } from "@/server/search/rate-limit";
import {
  searchGrouped,
  searchKind,
  setYearsFor,
  type SearchHit,
} from "@/server/search/search-service";

// Search result pages are never indexed.
export const metadata = buildMetadata({
  title: "Search DJ Sets, Artists and Tracks",
  description: "Search DJ sets, tracklists, artists, festivals, events and venues.",
  path: "/search",
  noIndex: true,
});

export const dynamic = "force-dynamic";

type SearchPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function HitRow({ hit }: { hit: SearchHit }) {
  if (hit.set) return <SetCard set={hit.set} />;
  return (
    <article className="group relative flex flex-col gap-1 border-t border-border py-4">
      <h3 className="leading-snug font-bold">
        <Link
          href={hit.href as Route}
          className="group-hover:text-primary after:absolute after:inset-0"
        >
          {hit.title}
        </Link>
      </h3>
      {hit.subtitle ? <p className="text-sm text-muted-foreground">{hit.subtitle}</p> : null}
    </article>
  );
}

function Tabs({
  query,
  active,
  totals,
}: {
  query: string;
  active: "all" | SearchKind;
  totals: Partial<Record<SearchKind, number>>;
}) {
  const tabs: { key: "all" | SearchKind; label: string }[] = [
    { key: "all", label: "All" },
    ...SEARCH_KINDS.filter((kind) => totals[kind] || kind === active).map((kind) => ({
      key: kind,
      label: `${kindLabels[kind].many} (${formatTotal(totals[kind] ?? 0)})`,
    })),
  ];
  return (
    <nav aria-label="Result types" className="mt-8 border-b border-border">
      <ul className="-mb-px flex flex-wrap gap-x-6">
        {tabs.map((tab) => (
          <li key={tab.key}>
            <Link
              href={searchHref({ q: query, type: tab.key }) as Route}
              aria-current={tab.key === active ? "page" : undefined}
              className={cn(
                "inline-block border-b-2 py-3 text-sm font-semibold",
                tab.key === active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const formatTotal = (n: number) => (n > 1000 ? "1000+" : String(n));

function NoResults({ query }: { query: string }) {
  return (
    <EmptyState
      className="mt-10"
      icon={SearchX}
      title={`Nothing found for “${query}”`}
      description="Only published sets, artists, tracks, festivals, events and venues are searchable. Check the spelling, try fewer words — or, if you have a link to the set, add it."
      action={
        <Button asChild variant="outline">
          <Link href="/sets/new">Add a DJ set</Link>
        </Button>
      }
    />
  );
}

function SetFiltersForm({ params, years }: { params: SearchParams; years: number[] }) {
  const select =
    "h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring";
  return (
    <form method="get" action="/search" className="mt-6 flex flex-wrap items-end gap-4">
      <input type="hidden" name="q" value={params.q} />
      <input type="hidden" name="type" value="set" />
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Sort by
        <select name="sort" defaultValue={params.sort} className={select}>
          <option value="relevance">Best match</option>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Year played
        <select
          name="year"
          defaultValue={params.year ? String(params.year) : ""}
          className={select}
        >
          <option value="">Any year</option>
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Played at
        <select name="at" defaultValue={params.at} className={select}>
          <option value="any">Anywhere</option>
          <option value="festival">A festival</option>
          <option value="event">An event</option>
        </select>
      </label>
      <Button type="submit" variant="outline">
        Apply
      </Button>
    </form>
  );
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = searchParamsSchema.parse(await searchParams);
  const display = params.q.trim().slice(0, SEARCH_MAX_LENGTH);
  const query = parseQuery(display);

  const header = (
    <>
      <PageHeader title={display ? `Results for “${display}”` : "Search"} />
      <Omnibox
        key={display}
        className="mt-10 max-w-4xl"
        defaultValue={display}
        autoFocus={!display}
      />
    </>
  );
  const wrap = (body: React.ReactNode) => (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      {header}
      {body}
    </div>
  );

  if (!display) return wrap(null);
  if (!query) {
    return wrap(
      <p className="mt-10 text-muted-foreground" role="status">
        Type at least {MIN_QUERY_LENGTH} letters or numbers to search.
      </p>,
    );
  }
  if (!isDatabaseConfigured()) return wrap(<NoResults query={display} />);

  const limited = searchRateLimiter.take(clientKey(await headers()));
  if (!limited.ok) {
    return wrap(
      <ErrorState
        className="mt-10"
        title="Too many searches"
        description={`Please wait ${limited.retryAfterSeconds} seconds and try again.`}
      />,
    );
  }

  const data = await loadResults(query, params).catch((error: unknown) => {
    console.error("[search] failed", error);
    return null;
  });
  if (!data) {
    return wrap(
      <ErrorState
        className="mt-10"
        title="Search failed"
        description="Something went wrong while searching. Try again in a moment."
      />,
    );
  }
  const { grouped, totals, paged, years } = data;
  if (grouped.groups.length === 0) return wrap(<NoResults query={display} />);

  if (!paged) {
    return wrap(
      <>
        <Tabs query={display} active="all" totals={totals} />
        <div className="mt-8 max-w-4xl space-y-12">
          {grouped.groups.map((group) => (
            <section key={group.kind} aria-labelledby={`results-${group.kind}`}>
              <div className="flex items-baseline justify-between gap-4">
                <h2 id={`results-${group.kind}`} className="text-xl font-bold">
                  {kindLabels[group.kind].many}
                </h2>
                {group.total > group.hits.length ? (
                  <Link
                    href={searchHref({ q: display, type: group.kind }) as Route}
                    className="text-sm font-semibold text-primary hover:underline"
                  >
                    All {formatTotal(group.total)} {kindLabels[group.kind].many.toLowerCase()}
                  </Link>
                ) : null}
              </div>
              <div className="mt-3">
                {group.hits.map((hit) => (
                  <HitRow key={hit.href} hit={hit} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </>,
    );
  }

  const kind = paged.kind;
  const from = (params.page - 1) * PAGE_SIZE + 1;
  return wrap(
    <>
      <Tabs query={display} active={kind} totals={totals} />
      {kind === "set" ? <SetFiltersForm params={params} years={years} /> : null}
      <section aria-labelledby="results-heading" className="mt-8 max-w-4xl">
        <h2 id="results-heading" className="sr-only">
          {kindLabels[kind].many}
        </h2>
        {paged.hits.length === 0 ? (
          <p className="text-muted-foreground" role="status">
            {params.page > 1
              ? "No more results."
              : `No ${kindLabels[kind].many.toLowerCase()} match “${display}” with these filters.`}
          </p>
        ) : (
          <>
            <p className="mb-2 text-sm text-muted-foreground" role="status">
              {from}–{from + paged.hits.length - 1} of {formatTotal(paged.total)}
            </p>
            {paged.hits.map((hit) => (
              <HitRow key={hit.href} hit={hit} />
            ))}
          </>
        )}
        <nav aria-label="Pages" className="mt-8 flex items-center justify-between gap-4">
          {params.page > 1 ? (
            <Button asChild variant="outline">
              <Link href={searchHref({ ...params, q: display, page: params.page - 1 }) as Route}>
                Previous page
              </Link>
            </Button>
          ) : (
            <span />
          )}
          {paged.hasMore && params.page < MAX_PAGE ? (
            <Button asChild variant="outline">
              <Link href={searchHref({ ...params, q: display, page: params.page + 1 }) as Route}>
                Next page
              </Link>
            </Button>
          ) : null}
        </nav>
      </section>
    </>,
  );
}

/** All database work for one results page (rendering happens outside, see the page). */
async function loadResults(query: ParsedQuery, params: SearchParams) {
  const db = getDb();
  const grouped = await searchGrouped(db, query);
  const totals = Object.fromEntries(grouped.groups.map((g) => [g.kind, g.total])) as Partial<
    Record<SearchKind, number>
  >;
  if (params.type === "all" || grouped.groups.length === 0) {
    return { grouped, totals, paged: null, years: [] as number[] };
  }
  const filters = { sort: params.sort, year: params.year, at: params.at };
  const [paged, years] = await Promise.all([
    searchKind(db, query, params.type, params.page, filters),
    params.type === "set" ? setYearsFor(db, query) : Promise.resolve([] as number[]),
  ]);
  return { grouped, totals, paged, years };
}
