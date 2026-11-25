import { ChevronDown } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import { playQueue, SetRow } from "@/features/dj-sets/components/set-row";
import type { DjSetSummary } from "@/features/dj-sets/types";
import type { Charts } from "@/server/charts/charts";

type Row = {
  key: string;
  href: Route | null;
  primary: string;
  secondary?: string;
  value: string;
  /** Set charts: cover, performers and the Play button. */
  set?: DjSetSummary;
};
type Chart = { id: string; title: string; note: string; empty: string; rows: Row[] };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Turns the loaded charts into rows. Order is the order shown. */
export function chartList(charts: Charts): Chart[] {
  return [
    {
      id: "most-viewed-sets",
      title: "Most played sets",
      note: "Most plays in the last 30 days (one per visitor a day, no cookies).",
      empty: "Plays are counted from now on — check back soon.",
      rows: charts.viewedSets.map((set) => ({
        key: set.slug,
        href: `/sets/${set.slug}` as Route,
        primary: set.title,
        value: plural(set.count, "play", "plays"),
        set: set.summary,
      })),
    },
    {
      id: "most-liked-sets",
      title: "Most saved sets",
      note: "Saved by the most members in the last 30 days (3 or more).",
      empty: "Sets appear here once three members save them.",
      rows: charts.likedSets.map((set) => ({
        key: set.slug,
        href: `/sets/${set.slug}` as Route,
        primary: set.title,
        value: plural(set.count, "save", "saves"),
        set: set.summary,
      })),
    },
    {
      id: "top-tracks",
      title: "Top tracks",
      note: "Played in the most published sets.",
      empty: "Charts fill up as verified tracklists are published.",
      rows: charts.topTracks.map((t) => ({
        key: t.slug,
        href: `/tracks/${t.slug}` as Route,
        primary: t.version ? `${t.title} (${t.version})` : t.title,
        secondary: t.artists ?? undefined,
        value: plural(t.sets, "set", "sets"),
      })),
    },
    {
      id: "trending-tracks",
      title: "Trending tracks",
      note: "Most played in sets published in the last 30 days.",
      empty: "No verified tracks in sets from the last 30 days yet.",
      rows: charts.trendingTracks.map((t) => ({
        key: t.slug,
        href: `/tracks/${t.slug}` as Route,
        primary: t.version ? `${t.title} (${t.version})` : t.title,
        secondary: t.artists ?? undefined,
        value: plural(t.sets, "set", "sets"),
      })),
    },
    {
      id: "top-mashup-tracks",
      title: "Top mashup tracks",
      note: "Played in a mashup in the most published sets.",
      empty: "Mashups appear here once editors mark them in tracklists.",
      rows: charts.mashupTracks.map((t) => ({
        key: t.slug,
        href: `/tracks/${t.slug}` as Route,
        primary: t.version ? `${t.title} (${t.version})` : t.title,
        secondary: t.artists ?? undefined,
        value: plural(t.sets, "set", "sets"),
      })),
    },
    {
      id: "top-artists",
      title: "Top artists",
      note: "Most published sets as a performer.",
      empty: "Artists appear here once their sets are published.",
      rows: charts.topArtists.map((a) => ({
        key: a.slug,
        href: `/artists/${a.slug}` as Route,
        primary: a.name,
        value: plural(a.sets, "set", "sets"),
      })),
    },
    {
      id: "most-liked-tracks",
      title: "Most saved tracks",
      note: "Saved by the most members in the last 30 days (3 or more).",
      empty: "Tracks appear here once three members save them.",
      rows: charts.likedTracks.map((t) => ({
        key: t.slug,
        href: `/tracks/${t.slug}` as Route,
        primary: t.version ? `${t.title} (${t.version})` : t.title,
        secondary: t.artists ?? undefined,
        value: plural(t.sets, "save", "saves"),
      })),
    },
    {
      id: "most-wanted-ids",
      title: "Most wanted IDs",
      note: "Unidentified tracks with the most open suggestions and votes.",
      empty: "No ID has a suggestion yet — be the first in ID Hunter.",
      rows: charts.wantedIds.map((id) => ({
        key: `${id.setSlug}-${id.position}`,
        href: `/sets/${id.setSlug}?suggest=${id.position}#suggest` as Route,
        primary: id.setTitle,
        secondary: `Track ${id.position}${id.startSeconds !== null ? ` at ${formatTimestamp(id.startSeconds)}` : ""}`,
        value: `${plural(id.suggestions, "suggestion", "suggestions")}, ${plural(id.votes, "vote", "votes")}`,
      })),
    },
    {
      id: "recently-identified",
      title: "Recently identified",
      note: "IDs named by the community and accepted by a moderator.",
      empty: "No community IDs accepted yet.",
      rows: charts.recentlyIdentified.map((r) => ({
        key: `${r.setSlug}-${r.position}-${r.identifiedAt.toISOString()}`,
        href: `/sets/${r.setSlug}` as Route,
        primary: `${r.artist} – ${r.title}`,
        secondary: r.setTitle,
        value: new Intl.DateTimeFormat("en-GB", {
          day: "numeric",
          month: "short",
          timeZone: "UTC",
        }).format(r.identifiedAt),
      })),
    },
    {
      id: "top-contributors",
      title: "Top contributors, last 4 weeks",
      note: "Most accepted suggestions. Only members with a public profile are listed.",
      empty: "No accepted suggestions from public profiles in the last 4 weeks.",
      rows: charts.contributors.map((c) => ({
        key: c.profileSlug ?? c.name,
        href: c.profileSlug ? (`/members/${c.profileSlug}` as Route) : null,
        primary: c.name,
        value: plural(c.accepted, "accepted", "accepted"),
      })),
    },
  ];
}

function ChartRows({ chart }: { chart: Chart }) {
  if (chart.rows.length === 0) {
    return <p className="px-5 pb-5 text-sm text-muted-foreground">{chart.empty}</p>;
  }
  if (chart.rows.some((row) => row.set)) {
    const queue = playQueue(chart.rows.map((row) => row.set));
    return (
      <ol className="px-3 pb-2 sm:px-5">
        {chart.rows.map((row, index) => (
          <li key={row.key} className="border-t border-border first:border-0">
            {row.set ? (
              <SetRow set={row.set} rank={index + 1} detail={row.value} queue={queue} />
            ) : (
              <p className="py-3 font-semibold">
                {index + 1}. {row.primary}
              </p>
            )}
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ol className="px-5 pb-3">
      {chart.rows.map((row, index) => (
        <li
          key={row.key}
          className="flex items-baseline gap-4 border-t border-border py-3 first:border-0"
        >
          <span className="tabular font-cue w-8 shrink-0 text-2xl leading-none">{index + 1}</span>
          <span className="min-w-0 flex-1">
            {row.href ? (
              <Link href={row.href} className="font-semibold hover:text-primary hover:underline">
                {row.primary}
              </Link>
            ) : (
              <span className="font-semibold">{row.primary}</span>
            )}
            {row.secondary ? (
              <span className="block text-sm text-muted-foreground">{row.secondary}</span>
            ) : null}
          </span>
          <span className="tabular shrink-0 text-sm text-muted-foreground">{row.value}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Charts as an accordion (native <details>, works without JavaScript). The first chart that
 * has rows starts open.
 */
export function ChartsAccordion({ charts }: { charts: Charts }) {
  const list = chartList(charts);
  const firstFilled = list.findIndex((chart) => chart.rows.length > 0);
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      {list.map((chart, index) => (
        <details
          key={chart.id}
          open={index === firstFilled}
          className="group border-b border-border last:border-0"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 hover:bg-muted [&::-webkit-details-marker]:hidden">
            <span>
              <span className="block font-bold">{chart.title}</span>
              <span className="block text-sm text-muted-foreground">{chart.note}</span>
            </span>
            <ChevronDown
              aria-hidden="true"
              className="size-5 shrink-0 transition-transform group-open:rotate-180"
            />
          </summary>
          <ChartRows chart={chart} />
        </details>
      ))}
    </div>
  );
}

/** Full charts page: every chart open, as its own section. */
export function ChartsSections({ charts }: { charts: Charts }) {
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      {chartList(charts).map((chart) => (
        <section
          key={chart.id}
          id={chart.id}
          aria-labelledby={`${chart.id}-heading`}
          className="scroll-mt-8 overflow-hidden rounded-2xl border border-border bg-card"
        >
          <div className="px-5 pt-5 pb-3">
            <h2 id={`${chart.id}-heading`} className="font-display text-2xl">
              {chart.title}
            </h2>
            <p className="text-sm text-muted-foreground">{chart.note}</p>
          </div>
          <ChartRows chart={chart} />
        </section>
      ))}
    </div>
  );
}

export function hasAnyChart(charts: Charts): boolean {
  return chartList(charts).some((chart) => chart.rows.length > 0);
}
