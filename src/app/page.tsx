import type { Route } from "next";
import { unstable_cache } from "next/cache";
import Link from "next/link";
import { isDatabaseConfigured } from "@/config/env.server";
import { siteConfig } from "@/config/site";
import type { DjSetSummary } from "@/features/dj-sets/types";
import { Omnibox } from "@/features/search/components/omnibox";
import { absoluteUrl, buildMetadata } from "@/lib/seo/metadata";
import { serializeJsonLd } from "@/features/dj-sets/seo";
import { FreshTracklists } from "@/features/home/components/fresh-tracklists";
import { PopularPlaylist } from "@/features/home/components/popular-playlist";
import { AddSetForm } from "@/features/dj-sets/components/add-set-form";
import { popularThisWeek } from "@/server/charts/popular";
import { genreCounts, type GenreCount } from "@/server/genres/genres";
import { SetTile, Shelf } from "@/features/home/components/set-tile";
import {
  loadCharts,
  mostVersionedTracks,
  type ChartFamily,
  type Charts,
} from "@/server/charts/charts";
import { idBoard } from "@/server/community/id-board";
import { IdBoard } from "@/features/home/components/id-board";
import { getDb } from "@/server/db/client";
import { listPublishedSets } from "@/server/sets/public-sets";
import { NewsCard } from "@/features/news/components/news-card";
import { listPublishedNews, type NewsSummary } from "@/server/news/news";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: siteConfig.defaultTitle,
  description: siteConfig.description,
  path: "/",
});

/** The hero reads like a tracklist: cue times on the left, the words as tracks. */
const cueLines = [
  { time: "00:00", word: "Find" },
  { time: "04:30", word: "every" },
  { time: "09:15", word: "track" },
  { time: "13:40", word: "in the set" },
];

async function readHome() {
  const db = getDb();
  const [sets, ids, charts, families, popular, genres, news] = await Promise.all([
    listPublishedSets(db, 12),
    idBoard(db, 6),
    loadCharts(db, 8),
    mostVersionedTracks(db, 6),
    popularThisWeek(db, 12).catch((error: unknown) => {
      // Before the listens table exists (migration) the home page still shows.
      console.error("[home] popular", error);
      return { tracks: [], byListens: false };
    }),
    genreCounts(db),
    listPublishedNews(db, 3).catch((error: unknown) => {
      console.error("[home] news", error);
      return [] as NewsSummary[];
    }),
  ]);
  return { sets, ids, charts, families, popular, genres, news };
}

/**
 * The home lists change slowly: read them from the database at most once a minute, so the page
 * answers fast (HOME_CACHE_SECONDS=0 turns this off, e.g. in tests).
 */
const cacheSeconds = Number(process.env.HOME_CACHE_SECONDS ?? 60);
const homeData =
  cacheSeconds > 0
    ? unstable_cache(readHome, ["home-lists-v2"], { revalidate: cacheSeconds, tags: ["home"] })
    : readHome;

async function loadHome() {
  const none = {
    sets: [] as DjSetSummary[],
    ids: { cards: [], total: 0 } as Awaited<ReturnType<typeof idBoard>>,
    charts: null as Charts | null,
    families: [] as ChartFamily[],
    popular: { tracks: [], byListens: false } as Awaited<ReturnType<typeof popularThisWeek>>,
    genres: [] as GenreCount[],
    news: [] as NewsSummary[],
  };
  if (!isDatabaseConfigured()) return none;
  try {
    return await homeData();
  } catch (error) {
    // The home page must render even when the database is unavailable.
    console.error("[home] could not load lists", error);
    return none;
  }
}

const listLink =
  "font-semibold hover:text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export default async function HomePage() {
  const { sets, ids, charts, families, popular, genres, news } = await loadHome();
  const mostPlayed = (charts?.viewedSets ?? []).flatMap((s) => (s.summary ? [s] : []));

  // Site name for search results ("TALEOFMUSIC" instead of the bare address).
  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteConfig.name,
    alternateName: ["Tale of Music", "taleofmusic.com"],
    url: absoluteUrl("/"),
    description: siteConfig.description,
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${absoluteUrl("/search")}?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd([website]) }}
      />
      <section className="pt-8 pb-8 sm:pt-10">
        <div>
          {/* One line, like a tracklist read across: cue time, then the word. */}
          <h1 className="font-cue flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[clamp(2rem,5.5vw,4.25rem)] leading-[0.95] sm:gap-x-7">
            {cueLines.map((line) => (
              <span key={line.time} className="inline-flex items-baseline gap-2">
                <span
                  aria-hidden="true"
                  className="tabular font-sans text-xs font-semibold tracking-normal text-muted-foreground normal-case [font-stretch:100%] sm:text-sm"
                >
                  {line.time}
                </span>
                <span>
                  {line.word}
                  <span className="sr-only"> </span>
                </span>
              </span>
            ))}
            <span aria-hidden="true" className="inline-flex items-baseline gap-2">
              <span className="tabular font-sans text-xs font-semibold tracking-normal text-muted-foreground normal-case [font-stretch:100%] sm:text-sm">
                ??:??
              </span>
              <span className="text-signal">ID?</span>
            </span>
          </h1>
          <Omnibox size="large" className="mt-6 max-w-3xl" />
        </div>
      </section>

      <div className="space-y-12 pb-20">
        {mostPlayed.length > 0 ? (
          <Shelf id="played-heading" title="Most played sets" href={"/charts" as Route}>
            {mostPlayed.slice(0, 6).map((item, index) => (
              <SetTile
                key={item.slug}
                set={item.summary!}
                note={`${item.count} plays`}
                priority={index < 2}
              />
            ))}
          </Shelf>
        ) : null}

        {news.length > 0 ? (
          <section aria-labelledby="news-heading">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="news-heading" className="text-2xl font-bold sm:text-3xl">
                News
              </h2>
              <Link href={"/news" as Route} className={listLink}>
                All news
              </Link>
            </div>
            <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {news.map((item) => (
                <NewsCard key={item.id} item={item} />
              ))}
            </div>
          </section>
        ) : null}

        <IdBoard cards={ids.cards} />

        <PopularPlaylist tracks={popular.tracks} byListens={popular.byListens} />

        <section
          aria-labelledby="add-set-heading"
          className="grid gap-6 rounded-2xl border border-border bg-card p-5 sm:p-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
        >
          <div>
            <h2 id="add-set-heading" className="text-2xl font-bold sm:text-3xl">
              Add a set or a tracklist
            </h2>
            <p className="mt-2 max-w-[48ch] text-sm text-muted-foreground">
              Paste the link to a DJ set on YouTube, SoundCloud or Mixcloud, and we read its name,
              performers and tracklist. No recording online? Paste the set&apos;s name and its
              tracklist. No account needed.
            </p>
          </div>
          <AddSetForm compact />
        </section>

        {/* Four equal panels in one row on wide screens, two on tablets. */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
          {families.length > 0 ? (
            <section
              aria-labelledby="remixed-heading"
              className="flex flex-col rounded-2xl bg-card p-5"
            >
              <h2 id="remixed-heading" className="text-xl font-bold sm:text-2xl">
                Most remixed
              </h2>
              <p className="text-sm text-muted-foreground">Tracks played in the most versions.</p>
              <ol className="mt-3 divide-y divide-border px-0">
                {families.slice(0, 5).map((track, index) => (
                  <li key={track.slug} className="flex items-center gap-3 py-3">
                    <span className="tabular font-cue w-6 text-2xl">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <Link href={`/tracks/${track.slug}` as Route} className={listLink}>
                        {track.title}
                      </Link>
                      <span className="block truncate text-sm text-muted-foreground">
                        {track.artist}
                      </span>
                    </span>
                    <span className="tabular shrink-0 rounded-full bg-lilac px-2.5 py-0.5 text-xs font-bold text-black">
                      {track.versions} versions
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          {charts && charts.mashupTracks.length > 0 ? (
            <section
              aria-labelledby="mashups-heading"
              className="flex flex-col rounded-2xl bg-card p-5"
            >
              <h2 id="mashups-heading" className="text-xl font-bold sm:text-2xl">
                Mashup favourites
              </h2>
              <p className="text-sm text-muted-foreground">Tracks DJs mash up most.</p>
              <ol className="mt-3 divide-y divide-border px-0">
                {charts.mashupTracks.slice(0, 5).map((track, index) => (
                  <li key={track.slug} className="flex items-center gap-3 py-3">
                    <span className="tabular font-cue w-6 text-2xl">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <Link href={`/tracks/${track.slug}` as Route} className={listLink}>
                        {track.title}
                        {track.version ? ` (${track.version})` : ""}
                      </Link>
                      <span className="block truncate text-sm text-muted-foreground">
                        {track.artists}
                      </span>
                    </span>
                    <span className="tabular shrink-0 text-sm text-muted-foreground">
                      {track.sets} sets
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          {charts && charts.topTracks.length > 0 ? (
            <section
              aria-labelledby="top-heading"
              className="flex flex-col rounded-2xl bg-card p-5"
            >
              <div className="flex items-baseline justify-between gap-4">
                <h2 id="top-heading" className="text-xl font-bold sm:text-2xl">
                  Top tracks
                </h2>
                <Link href="/charts" className="text-sm font-semibold text-primary hover:underline">
                  All charts
                </Link>
              </div>
              <ol className="mt-3">
                {charts.topTracks.slice(0, 5).map((track, index) => (
                  <li
                    key={track.slug}
                    className="flex items-center gap-3 border-b border-border py-3 last:border-0"
                  >
                    <span className="tabular font-cue w-6 text-2xl">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <Link href={`/tracks/${track.slug}` as Route} className={listLink}>
                        {track.title}
                        {track.version ? ` (${track.version})` : ""}
                      </Link>
                      <span className="block truncate text-sm text-muted-foreground">
                        {track.artists}
                      </span>
                    </span>
                    <span className="tabular shrink-0 text-sm text-muted-foreground">
                      {track.sets} sets
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          {charts && charts.contributors.length > 0 ? (
            <section
              aria-labelledby="hunters-heading"
              className="flex flex-col rounded-2xl bg-card p-5"
            >
              <h2 id="hunters-heading" className="text-xl font-bold sm:text-2xl">
                Top ID hunters
              </h2>
              <p className="text-sm text-muted-foreground">Most tracks named by the community.</p>
              <ol className="mt-3 divide-y divide-border">
                {charts.contributors.slice(0, 5).map((person, index) => (
                  <li key={person.name} className="flex items-center gap-3 py-3">
                    <span className="tabular font-cue w-6 text-2xl">{index + 1}</span>
                    <span className="flex-1 truncate">
                      {person.profileSlug ? (
                        <Link href={`/members/${person.profileSlug}` as Route} className={listLink}>
                          {person.name}
                        </Link>
                      ) : (
                        person.name
                      )}
                    </span>
                    <span className="tabular shrink-0 text-sm text-muted-foreground">
                      {person.accepted} IDs
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>

        <FreshTracklists
          initial={sets}
          genres={[...genres].sort((a, b) => b.sets - a.sets).slice(0, 10)}
        />
      </div>
    </div>
  );
}
