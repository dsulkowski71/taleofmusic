import type { Route } from "next";
import { Play } from "lucide-react";
import Link from "next/link";
import { isDatabaseConfigured } from "@/config/env.server";
import { siteConfig } from "@/config/site";
import type { DjSetSummary } from "@/features/dj-sets/types";
import { SpinBadge } from "@/features/home/components/spin-badge";
import { Omnibox } from "@/features/search/components/omnibox";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import { buildMetadata } from "@/lib/seo/metadata";
import { SetTile, Shelf } from "@/features/home/components/set-tile";
import {
  loadCharts,
  mostVersionedTracks,
  type ChartFamily,
  type Charts,
} from "@/server/charts/charts";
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
    ids: [] as Awaited<ReturnType<typeof listOpenIds>>,
    charts: null as Charts | null,
    genres: [] as GenreCount[],
    families: [] as ChartFamily[],
  };
  if (!isDatabaseConfigured()) return none;
  try {
    const db = getDb();
    const [sets, ids, charts, genres, families] = await Promise.all([
      listPublishedSets(db, 12),
      listOpenIds(db, 6),
      loadCharts(db, 8),
      genreCounts(db),
      mostVersionedTracks(db, 6),
    ]);
    return { sets, ids, charts, genres, families };
  } catch (error) {
    // The home page must render even when the database is unavailable.
    console.error("[home] could not load lists", error);
    return none;
  }
}

const listLink =
  "font-semibold hover:text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export default async function HomePage() {
  const { sets, ids, charts, genres, families } = await loadHome();
  const mostPlayed = (charts?.viewedSets ?? []).flatMap((s) => (s.summary ? [s] : []));

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
      <section className="flex flex-col gap-8 pt-10 pb-10 sm:pt-14 lg:flex-row lg:items-end lg:justify-between">
        <div>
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
          <p className="mt-6 max-w-[56ch] text-lg">
            Tracklists, IDs, remixes and mashups from DJ sets. Search the catalogue or paste a set
            link — the festival, date and tracks are filled in for you.
          </p>
          <Omnibox size="large" className="mt-5 max-w-3xl" />
        </div>
        <SpinBadge
          href="/sets/new"
          text="Paste a link · we fill in the rest · Paste a link · we fill in the rest · "
          center="Add a set"
        />
      </section>

      <div className="grid grid-cols-1 items-start gap-10 pb-20 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Right column on wide screens; first on phones, because IDs are what we're about. */}
        <aside
          aria-label="Community"
          className="min-w-0 space-y-8 lg:sticky lg:top-6 lg:order-last"
        >
          <section aria-labelledby="ids-heading" className="rounded-2xl bg-lilac p-5 text-black">
            <h2 id="ids-heading" className="font-cue text-5xl leading-[0.85]">
              Know this ID?
            </h2>
            <p className="mt-2 text-sm">
              Press play to hear the moment, then tell us what plays — no account needed, a
              moderator checks it.
            </p>
            {ids.length > 0 ? (
              <ul className="mt-4 divide-y divide-black/15 border-y border-black/15">
                {ids.map((id) => (
                  <li
                    key={`${id.setSlug}-${id.position}`}
                    className="flex items-center gap-3 py-2.5"
                  >
                    {id.startSeconds !== null ? (
                      <Link
                        href={`/sets/${id.setSlug}?play=1&t=${id.startSeconds}` as Route}
                        aria-label={`Play ${id.setTitle} from ${formatTimestamp(id.startSeconds)}`}
                        title="Listen from this moment"
                        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-black text-white hover:bg-primary focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:outline-none"
                      >
                        <Play aria-hidden="true" className="ml-0.5 size-4 fill-current" />
                      </Link>
                    ) : (
                      <span aria-hidden="true" className="size-9 shrink-0" />
                    )}
                    <span className="min-w-0 flex-1">
                      <Link
                        href={`/sets/${id.setSlug}?suggest=${id.position}#suggest` as Route}
                        className="block truncate text-sm font-semibold hover:underline"
                      >
                        {id.setTitle}
                      </Link>
                      <span className="tabular text-xs">
                        {id.startSeconds !== null ? formatTimestamp(id.startSeconds) : "–"}, track{" "}
                        {id.position}
                      </span>
                    </span>
                    <span className="rounded-full bg-signal px-2 py-0.5 text-xs font-bold">ID</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm font-semibold">Every track is named right now.</p>
            )}
            <Link
              href="/id-hunter"
              className="mt-4 inline-flex h-11 items-center rounded-full bg-black px-5 text-sm font-bold text-white hover:bg-primary"
            >
              Open ID Hunter
            </Link>
          </section>

          {charts && charts.recentlyIdentified.length > 0 ? (
            <section aria-labelledby="solved-heading">
              <h2 id="solved-heading" className="text-lg font-bold">
                Just identified
              </h2>
              <ul className="mt-3 space-y-3">
                {charts.recentlyIdentified.slice(0, 5).map((item) => (
                  <li key={`${item.setSlug}-${item.position}-${item.title}`} className="text-sm">
                    <span className="mr-1.5 rounded-full bg-black px-1.5 py-0.5 text-[11px] font-bold text-white line-through decoration-signal decoration-2">
                      ID
                    </span>
                    <b>{item.artist}</b> – {item.title}
                    <Link
                      href={`/sets/${item.setSlug}` as Route}
                      className="block truncate text-muted-foreground hover:underline"
                    >
                      in {item.setTitle}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {charts && charts.contributors.length > 0 ? (
            <section aria-labelledby="hunters-heading">
              <h2 id="hunters-heading" className="text-lg font-bold">
                Top ID hunters
              </h2>
              <ol className="mt-3 space-y-2 text-sm">
                {charts.contributors.slice(0, 5).map((person, index) => (
                  <li key={person.name} className="flex items-center gap-3">
                    <span className="tabular w-5 font-bold">{index + 1}</span>
                    <span className="flex-1 truncate">
                      {person.profileSlug ? (
                        <Link href={`/members/${person.profileSlug}` as Route} className={listLink}>
                          {person.name}
                        </Link>
                      ) : (
                        person.name
                      )}
                    </span>
                    <span className="tabular text-muted-foreground">{person.accepted} IDs</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </aside>

        <div className="min-w-0 space-y-12">
          {sets.length > 0 ? (
            <Shelf id="fresh-heading" title="Fresh tracklists" href={"/sets" as Route}>
              {sets.map((set) => (
                <SetTile key={set.slug} set={set} />
              ))}
            </Shelf>
          ) : (
            <p className="rounded-2xl bg-card p-6 text-muted-foreground">
              No published sets yet. Paste a link above to add the first one.
            </p>
          )}

          {mostPlayed.length > 0 ? (
            <Shelf id="played-heading" title="Most played sets" href={"/charts" as Route}>
              {mostPlayed.map((item) => (
                <SetTile key={item.slug} set={item.summary!} note={`${item.count} plays`} />
              ))}
            </Shelf>
          ) : null}

          {families.length > 0 || (charts?.mashupTracks.length ?? 0) > 0 ? (
            <div className="grid gap-8 md:grid-cols-2">
              {families.length > 0 ? (
                <section aria-labelledby="remixed-heading">
                  <h2 id="remixed-heading" className="text-xl font-bold sm:text-2xl">
                    Most remixed
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Tracks played in the most versions.
                  </p>
                  <ol className="mt-3 divide-y divide-border rounded-2xl bg-card px-4">
                    {families.map((track, index) => (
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
                <section aria-labelledby="mashups-heading">
                  <h2 id="mashups-heading" className="text-xl font-bold sm:text-2xl">
                    Mashup favourites
                  </h2>
                  <p className="text-sm text-muted-foreground">Tracks DJs mash up most.</p>
                  <ol className="mt-3 divide-y divide-border rounded-2xl bg-card px-4">
                    {charts.mashupTracks.slice(0, 6).map((track, index) => (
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
            </div>
          ) : null}

          {charts && charts.topTracks.length > 0 ? (
            <section aria-labelledby="top-heading">
              <div className="flex items-baseline justify-between gap-4">
                <h2 id="top-heading" className="text-xl font-bold sm:text-2xl">
                  Top tracks in sets
                </h2>
                <Link href="/charts" className="text-sm font-semibold text-primary hover:underline">
                  All charts
                </Link>
              </div>
              <ol className="mt-3 grid gap-x-8 rounded-2xl bg-card px-4 sm:grid-cols-2">
                {charts.topTracks.slice(0, 8).map((track, index) => (
                  <li
                    key={track.slug}
                    className="flex items-center gap-3 border-b border-border py-3 last:border-0 sm:[&:nth-last-child(2)]:border-0"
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

          <section aria-labelledby="genres-heading">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="genres-heading" className="text-xl font-bold sm:text-2xl">
                Browse by genre
              </h2>
              <Link href="/genres" className="text-sm font-semibold text-primary hover:underline">
                All genres
              </Link>
            </div>
            {genres.length > 0 ? (
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {genres.slice(0, 8).map((genre, index) => (
                  <li key={genre.slug}>
                    <Link
                      href={`/genres/${genre.slug}` as Route}
                      className="flex aspect-[16/9] flex-col justify-between rounded-xl p-4 text-white hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                      style={{
                        backgroundColor: ["#5b3df5", "#111111", "#c0261c", "#1f7a5c"][index % 4],
                      }}
                    >
                      <span className="text-lg leading-tight font-bold">{genre.name}</span>
                      <span className="tabular text-sm text-white/80">
                        {genre.sets} {genre.sets === 1 ? "set" : "sets"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-muted-foreground">
                Genres appear as soon as editors tag sets.{" "}
                <Link href="/genres" className="underline">
                  See the list
                </Link>
                .
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
