import { SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Omnibox } from "@/features/search/components/omnibox";
import { SEARCH_MAX_LENGTH } from "@/features/search/omnibox-schema";
import { buildMetadata } from "@/lib/seo/metadata";

// Search result pages are never indexed.
export const metadata = buildMetadata({
  title: "Search DJ Sets, Artists and Tracks",
  description: "Search DJ sets, tracklists, artists, festivals and tracks.",
  path: "/search",
  noIndex: true,
});

type SearchPageProps = {
  searchParams: Promise<{ q?: string | string[] }>;
};

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const { q } = await searchParams;
  const query = (typeof q === "string" ? q : "").trim().slice(0, SEARCH_MAX_LENGTH);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader title={query ? `Results for “${query}”` : "Search"} />
      <Omnibox key={query} className="mt-10 max-w-4xl" defaultValue={query} autoFocus={!query} />

      {query ? (
        <EmptyState
          className="mt-10"
          icon={SearchX}
          title={`Nothing found for “${query}”`}
          description="The catalogue is just getting started — DJ sets, artists and tracks show up in search as soon as they're published. Have a link to the set you're looking for? Add it."
          action={
            <Button asChild variant="outline">
              <Link href="/sets/new">Add a DJ set</Link>
            </Button>
          }
        />
      ) : null}
    </div>
  );
}
