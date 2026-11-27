import { Radio } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { cache } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { buildMetadata } from "@/lib/seo/metadata";
import { listShows, MIN_EPISODES_FOR_SHOW } from "@/server/catalog/radio-shows";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const DESCRIPTION =
  "Radio shows and podcasts — A State of Trance, Group Therapy, Drumcode Radio and more — with every episode's tracklist.";

const load = cache(async () => (isDatabaseConfigured() ? listShows(getDb()) : []));

export async function generateMetadata(): Promise<Metadata> {
  const shows = await load();
  return buildMetadata({
    title: "Radio Shows & Podcasts Tracklists",
    description: DESCRIPTION,
    path: "/shows",
    noIndex: !shows.some((show) => show.episodes >= MIN_EPISODES_FOR_SHOW),
    follow: true,
  });
}

export default async function ShowsPage() {
  const shows = await load();
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader title="Radio shows & podcasts" description={DESCRIPTION} />
      {shows.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Radio}
          title="No episodes yet"
          description="Shows appear here once an episode with its tracklist is published."
        />
      ) : (
        <ul aria-label="Radio shows" className="mt-8 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {shows.map((show) => (
            <li key={show.slug} className="border-b border-border py-3">
              <div className="flex items-baseline justify-between gap-4">
                <Link
                  href={`/shows/${show.slug}` as Route}
                  className="font-semibold hover:text-primary"
                >
                  {show.name}
                </Link>
                <span className="tabular shrink-0 text-sm text-muted-foreground">
                  {show.episodes} {show.episodes === 1 ? "episode" : "episodes"}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">Hosted by {show.host}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
