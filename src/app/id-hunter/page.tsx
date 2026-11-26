import { ScanSearch } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { isDatabaseConfigured } from "@/config/env.server";
import { IdHunterList } from "@/features/community/components/id-hunter-list";
import { genreName, isGenreSlug } from "@/features/genres/genres";
import { buildMetadata } from "@/lib/seo/metadata";
import { loadCharts, type Charts } from "@/server/charts/charts";
import { hunterStats, idBoard, type IdCard } from "@/server/community/id-board";
import { getDb } from "@/server/db/client";
import { genreCounts, type GenreCount } from "@/server/genres/genres";

export const dynamic = "force-dynamic";

const DESCRIPTION = "Unidentified tracks from DJ sets, waiting for someone who knows the ID.";

// A list of open questions, not content pages: kept out of search engines.
export const metadata: Metadata = buildMetadata({
  title: "ID Hunter: Unidentified Tracks",
  description: DESCRIPTION,
  path: "/id-hunter",
  noIndex: true,
});

type Props = { searchParams: Promise<{ genre?: string | string[] }> };

async function load(genre: string | undefined) {
  const empty = {
    cards: [] as IdCard[],
    stats: { open: 0, namedThisWeek: 0, waiting: 0 },
    genres: [] as GenreCount[],
    charts: null as Charts | null,
  };
  if (!isDatabaseConfigured()) return empty;
  const db = getDb();
  const [board, stats, genres, charts] = await Promise.all([
    idBoard(db, 150, { genre }),
    hunterStats(db),
    genreCounts(db),
    loadCharts(db, 8),
  ]);
  return { cards: board.cards, stats, genres, charts };
}

const chip =
  "inline-flex h-9 items-center rounded-full px-4 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none";

export default async function IdHunterPage({ searchParams }: Props) {
  const raw = (await searchParams).genre;
  const genre = typeof raw === "string" && isGenreSlug(raw) ? raw : undefined;
  const { cards, stats, genres, charts } = await load(genre);

  return (
    <div className="mx-auto max-w-[1400px] space-y-8 px-4 pt-8 pb-16 sm:px-6 sm:pt-10">
      <section
        aria-labelledby="hunter-heading"
        className="grid gap-6 rounded-3xl bg-lilac p-6 text-black sm:p-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end"
      >
        <div>
          <h1 id="hunter-heading" className="font-cue text-7xl leading-[0.85] sm:text-9xl">
            ID Hunter
          </h1>
          <p className="mt-4 max-w-[52ch] text-lg">
            {DESCRIPTION} Press play to hear the moment, look at what plays around it, then name
            it — no account needed, a moderator checks every answer.
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-6 text-center lg:text-left">
          <div>
            <dt className="text-sm">Open IDs</dt>
            <dd className="tabular font-cue text-5xl leading-none">{stats.open}</dd>
          </div>
          <div>
            <dt className="text-sm">Named this week</dt>
            <dd className="tabular font-cue text-5xl leading-none">{stats.namedThisWeek}</dd>
          </div>
          <div>
            <dt className="text-sm">Guesses waiting</dt>
            <dd className="tabular font-cue text-5xl leading-none">{stats.waiting}</dd>
          </div>
        </dl>
      </section>

      {genres.length > 0 ? (
        <nav aria-label="Filter by genre">
          <ul className="flex flex-wrap gap-2">
            <li>
              <Link
                href="/id-hunter"
                aria-current={genre ? undefined : "page"}
                className={`${chip} ${genre ? "border border-input hover:bg-muted" : "bg-black text-white"}`}
              >
                All genres
              </Link>
            </li>
            {genres.map((g) => (
              <li key={g.slug}>
                <Link
                  href={`/id-hunter?genre=${g.slug}` as Route}
                  aria-current={genre === g.slug ? "page" : undefined}
                  className={`${chip} ${genre === g.slug ? "bg-black text-white" : "border border-input hover:bg-muted"}`}
                >
                  {g.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {cards.length === 0 ? (
        <EmptyState
          icon={ScanSearch}
          title={genre ? `No open ${genreName(genre)} IDs` : "No open IDs yet"}
          description="When a published tracklist has an unidentified track, it's listed here so anyone who recognises it can name it."
          action={
            <Button asChild>
              <Link href="/sets/new">Add a DJ set</Link>
            </Button>
          }
        />
      ) : (
        <IdHunterList cards={cards} />
      )}

      {charts && (charts.recentlyIdentified.length > 0 || charts.contributors.length > 0) ? (
        <div className="grid gap-6 md:grid-cols-2">
          {charts.recentlyIdentified.length > 0 ? (
            <section aria-labelledby="solved-heading" className="rounded-2xl bg-card p-5">
              <h2 id="solved-heading" className="text-lg font-bold">
                Just identified
              </h2>
              <ul className="mt-3 space-y-3">
                {charts.recentlyIdentified.slice(0, 6).map((item) => (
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
          {charts.contributors.length > 0 ? (
            <section aria-labelledby="hunters-heading" className="rounded-2xl bg-card p-5">
              <h2 id="hunters-heading" className="text-lg font-bold">
                Top ID hunters
              </h2>
              <ol className="mt-3 space-y-2 text-sm">
                {charts.contributors.slice(0, 8).map((person, index) => (
                  <li key={person.name} className="flex items-center gap-3">
                    <span className="tabular w-5 font-bold">{index + 1}</span>
                    <span className="flex-1 truncate">
                      {person.profileSlug ? (
                        <Link
                          href={`/members/${person.profileSlug}` as Route}
                          className="font-semibold hover:text-primary hover:underline"
                        >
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
        </div>
      ) : null}
    </div>
  );
}
