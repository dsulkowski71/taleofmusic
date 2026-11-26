import type { Route } from "next";
import { Play } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { mainNav } from "@/config/navigation";
import { isDatabaseConfigured } from "@/config/env.server";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";
import { setPlatforms } from "@/features/dj-sets/platforms";
import type { DjSetSummary } from "@/features/dj-sets/types";
import { SpinBadge } from "@/features/home/components/spin-badge";
import { Omnibox } from "@/features/search/components/omnibox";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import { buildMetadata } from "@/lib/seo/metadata";
import { ChartsAccordion } from "@/features/charts/components/charts-panel";
import { playQueue, setDetail, SetRow } from "@/features/dj-sets/components/set-row";
import { loadCharts, type Charts } from "@/server/charts/charts";
import { listOpenIds } from "@/server/community/submissions";
import { getDb } from "@/server/db/client";
import { genreCounts, type GenreCount } from "@/server/genres/genres";
import { listPublishedSets } from "@/server/sets/public-sets";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: siteConfig.defaultTitle,
  description: siteConfig.description,
  path: "/",
});

const browseSections = mainNav.filter((item) => item.href !== "/discover");

/** The hero reads like a tracklist: cue times on the left, the words as tracks. */
const cueLines = [
  { time: "00:00", word: "Find" },
  { time: "04:30", word: "every" },
  { time: "09:15", word: "track" },
  { time: "13:40", word: "in the set" },
];

async function loadHome() {
  const none = {
    sets: [] as DjSetSummary[],
    ids: [],
    charts: null as Charts | null,
    genres: [] as GenreCount[],
  };
  if (!isDatabaseConfigured()) return none;
  try {
    const db = getDb();
    const [sets, ids, charts, genres] = await Promise.all([
      listPublishedSets(db, 6),
      listOpenIds(db, 4),
      loadCharts(db, 5),
      genreCounts(db),
    ]);
    return { sets, ids, charts, genres };
  } catch (error) {
    // The home page must render even when the database is unavailable.
    console.error("[home] could not load lists", error);
    return none;
  }
}

export default async function HomePage() {
  const { sets, ids, charts, genres } = await loadHome();
  const latestQueue = playQueue(sets);

  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pt-10 pb-16 sm:px-6 sm:pt-16 sm:pb-20">
        <div className="flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
          <h1 className="font-cue text-[clamp(1.75rem,7.5vw,4.75rem)] leading-[0.9]">
            {cueLines.map((line) => (
              <span key={line.time} className="flex items-baseline gap-3 sm:gap-6">
                <span
                  aria-hidden="true"
                  className="tabular w-12 shrink-0 font-sans text-xs font-semibold tracking-normal text-muted-foreground normal-case [font-stretch:100%] sm:w-16 sm:text-sm"
                >
                  {line.time}
                </span>
                <span>
                  {line.word}
                  <span className="sr-only"> </span>
                </span>
              </span>
            ))}
            <span aria-hidden="true" className="flex items-baseline gap-3 sm:gap-6">
              <span className="tabular w-12 shrink-0 font-sans text-xs font-semibold tracking-normal text-muted-foreground normal-case [font-stretch:100%] sm:w-16 sm:text-sm">
                ??:??
              </span>
              <span className="text-signal">ID?</span>
            </span>
          </h1>
          <SpinBadge
            href="/sets/new"
            text="Paste a link · we fill in the rest · Paste a link · we fill in the rest · "
            center="Add a set"
          />
        </div>

        <p className="mt-10 max-w-[58ch] text-lg sm:text-xl">
          Tracklists for DJ sets from clubs and festivals. Search the catalogue, or paste a link —
          the festival, date and tracks are filled in for you.
        </p>
        <Omnibox size="large" className="mt-6 max-w-4xl" />
        <div className="mt-6 flex flex-wrap items-center gap-2 text-sm">
          <span className="mr-1 text-muted-foreground">Sets from</span>
          {(Object.keys(setPlatforms) as (keyof typeof setPlatforms)[]).map((id) => (
            <span
              key={id}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-black px-4 font-semibold text-white"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-2.5 rounded-full",
                  id === "youtube" && "bg-[#ff3b30]",
                  id === "soundcloud" && "bg-[#ff7a00]",
                  id === "mixcloud" && "bg-lilac",
                )}
              />
              {setPlatforms[id].name}
            </span>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="ids-heading"
        className="mx-auto mb-16 max-w-6xl px-4 sm:mb-20 sm:px-6"
      >
        <div className="grid gap-8 rounded-2xl bg-lilac p-6 sm:p-10 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 id="ids-heading" className="font-cue text-6xl leading-[0.85] sm:text-8xl">
              Know this ID?
            </h2>
            <p className="mt-4 max-w-[40ch]">
              Tracks nobody has named yet. Press play to hear the moment, then tell us what plays —
              no account needed, a moderator checks it.
            </p>
            <Button asChild className="mt-6">
              <Link href="/id-hunter">Open ID Hunter</Link>
            </Button>
          </div>
          {ids.length > 0 ? (
            <ul aria-label="Open IDs" className="self-end">
              {ids.map((id) => (
                <li
                  key={`${id.setSlug}-${id.position}`}
                  className="flex items-baseline gap-4 border-t border-black/20 py-2.5"
                >
                  <span className="tabular w-14 shrink-0 text-sm font-semibold">
                    {id.startSeconds !== null
                      ? formatTimestamp(id.startSeconds)
                      : `#${id.position}`}
                  </span>
                  <Link
                    href={`/sets/${id.setSlug}?suggest=${id.position}#suggest` as Route}
                    className="min-w-0 flex-1 font-semibold hover:underline"
                  >
                    {id.setTitle}
                  </Link>
                  <span className="tabular rounded-full bg-black px-2.5 py-0.5 text-xs font-bold text-white">
                    ID
                  </span>
                  {id.startSeconds !== null ? (
                    <Link
                      href={`/sets/${id.setSlug}?play=1&t=${id.startSeconds}` as Route}
                      aria-label={`Play ${id.setTitle} from ${formatTimestamp(id.startSeconds)}`}
                      title="Listen from this moment"
                      className="inline-flex size-10 shrink-0 items-center justify-center self-center rounded-full bg-black text-white hover:bg-primary focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:outline-none"
                    >
                      <Play aria-hidden="true" className="ml-0.5 size-4 fill-current" />
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      {sets.length > 0 ? (
        <section aria-labelledby="latest-heading" className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="latest-heading" className="font-display text-3xl sm:text-4xl">
              Latest sets
            </h2>
            <Link href="/sets" className="font-semibold text-primary underline">
              All DJ sets
            </Link>
          </div>
          <ol className="mt-6 overflow-hidden rounded-2xl border border-border bg-card px-3 sm:px-5">
            {sets.map((set) => (
              <li key={set.slug} className="border-b border-border last:border-0">
                <SetRow set={set} queue={latestQueue} detail={setDetail(set)} />
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {charts ? (
        <section
          aria-labelledby="charts-heading"
          className="mx-auto mt-16 max-w-6xl px-4 sm:mt-20 sm:px-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="charts-heading" className="font-display text-3xl sm:text-4xl">
              Charts
            </h2>
            <Link href="/charts" className="font-semibold text-primary underline">
              All charts
            </Link>
          </div>
          <div className="mt-6">
            <ChartsAccordion charts={charts} />
          </div>
        </section>
      ) : null}

      <section
        aria-labelledby="browse-heading"
        className="mx-auto mt-16 max-w-6xl px-4 sm:mt-20 sm:px-6"
      >
        <h2 id="browse-heading" className="font-display text-3xl sm:text-4xl">
          Browse
        </h2>
        {genres.length > 0 ? (
          <ul aria-label="Genres" className="mt-6 flex flex-wrap gap-2">
            {genres.map((genre) => (
              <li key={genre.slug}>
                <Link
                  href={`/genres/${genre.slug}` as Route}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-black px-4 font-semibold text-white hover:bg-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                >
                  {genre.name}
                  <span className="tabular text-sm font-normal text-white/70">{genre.sets}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <ul className="mt-6 grid gap-x-12 sm:grid-cols-2">
          {browseSections.map((item) => (
            <li key={item.href} className="border-t border-black">
              <Link href={item.href} className="group block py-6">
                <span className="font-display block text-2xl group-hover:text-primary">
                  {item.title}
                </span>
                <span className="mt-1 block text-muted-foreground">{item.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
