import type { Metadata } from "next";
import { cache } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { EmbedNotice } from "@/features/player/embed-notice";
import { isDatabaseConfigured } from "@/config/env.server";
import { ChartsSections, hasAnyChart } from "@/features/charts/components/charts-panel";
import { buildMetadata } from "@/lib/seo/metadata";
import { loadCharts, type Charts } from "@/server/charts/charts";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const DESCRIPTION =
  "Top and trending tracks from published DJ sets, top artists, the most wanted IDs and the community's latest finds.";

const empty: Charts = {
  topTracks: [],
  trendingTracks: [],
  topArtists: [],
  wantedIds: [],
  recentlyIdentified: [],
  contributors: [],
  viewedSets: [],
  likedSets: [],
  likedTracks: [],
  mashupTracks: [],
};

const load = cache(async (): Promise<Charts> => {
  if (!isDatabaseConfigured()) return empty;
  return loadCharts(getDb(), 20);
});

// Indexed only when there is something to rank (no empty chart pages in search results).
export async function generateMetadata(): Promise<Metadata> {
  const charts = await load();
  return buildMetadata({
    title: "DJ Set Charts: Top Tracks and IDs",
    description: DESCRIPTION,
    path: "/charts",
    noIndex: !hasAnyChart(charts),
    follow: true,
  });
}

export default async function ChartsPage() {
  const charts = await load();
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="Charts"
        description="Counted from published sets and accepted community IDs — no guesses, no paid placements."
      />
      <EmbedNotice className="mt-4" />
      <div className="mt-8">
        <ChartsSections charts={charts} />
      </div>
    </div>
  );
}
