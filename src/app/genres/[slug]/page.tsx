import type { Metadata, Route } from "next";
import { EmbedNotice } from "@/features/player/embed-notice";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Pagination } from "@/components/layout/pagination";
import { isDatabaseConfigured } from "@/config/env.server";
import { playQueue, setDetail, SetRow } from "@/features/dj-sets/components/set-row";
import {
  genreName,
  genreParent,
  GENRES,
  isGenreSlug,
  type GenreSlug,
} from "@/features/genres/genres";
import { PUBLIC_PAGE_SIZE, pagePath, parsePageParam } from "@/lib/paging/page-param";
import { buildMetadata } from "@/lib/seo/metadata";
import { getDb } from "@/server/db/client";
import { genreSetCount, topArtistsInGenre, topTracksInGenre } from "@/server/genres/genres";
import { listPublishedSets } from "@/server/sets/public-sets";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

const load = cache(async (genre: GenreSlug, page: number) => {
  if (!isDatabaseConfigured())
    return { sets: [], hasMore: false, total: 0, artists: [], tracks: [] };
  const db = getDb();
  const [sets, total, artists, tracks] = await Promise.all([
    listPublishedSets(db, PUBLIC_PAGE_SIZE + 1, (page - 1) * PUBLIC_PAGE_SIZE, { genre }),
    genreSetCount(db, genre),
    page === 1 ? topArtistsInGenre(db, genre) : Promise.resolve([]),
    page === 1 ? topTracksInGenre(db, genre) : Promise.resolve([]),
  ]);
  return {
    sets: sets.slice(0, PUBLIC_PAGE_SIZE),
    hasMore: sets.length > PUBLIC_PAGE_SIZE,
    total,
    artists,
    tracks,
  };
});

function describe(name: string, total: number) {
  return total > 0
    ? `${name} DJ sets with full tracklists — ${total} ${total === 1 ? "set" : "sets"}, the artists who play them and the tracks played most.`
    : `${name} DJ sets with tracklists.`;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!isGenreSlug(slug)) return {};
  const page = parsePageParam((await searchParams).page);
  const { total } = await load(slug, page);
  const name = genreName(slug);
  return buildMetadata({
    title: `${name} DJ Sets & Tracklists`,
    description: describe(name, total),
    path: pagePath(`/genres/${slug}`, page),
    noIndex: total === 0 || page > 1,
    follow: true,
  });
}

export default async function GenrePage({ params, searchParams }: Props) {
  const { slug } = await params;
  if (!isGenreSlug(slug)) notFound();
  const page = parsePageParam((await searchParams).page);
  const { sets, hasMore, total, artists, tracks } = await load(slug, page);
  const name = genreName(slug);
  const queue = playQueue(sets);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6 sm:pt-16">
      <PageHeader title={`${name} DJ sets`} description={describe(name, total)} />
      {(() => {
        const parent = genreParent(slug);
        const children = GENRES.filter((g) => g.parent === slug);
        if (!parent && children.length === 0) return null;
        return (
          <nav
            aria-label="Related styles"
            className="mt-4 flex flex-wrap items-center gap-2 text-sm"
          >
            {parent ? (
              <>
                <span className="text-muted-foreground">Part of</span>
                <Link
                  href={`/genres/${parent}` as Route}
                  className="inline-flex h-8 items-center rounded-full border border-input px-3 font-semibold hover:bg-muted"
                >
                  {genreName(parent)}
                </Link>
              </>
            ) : (
              <span className="text-muted-foreground">Styles</span>
            )}
            {(parent ? GENRES.filter((g) => g.parent === parent && g.slug !== slug) : children).map(
              (g) => (
                <Link
                  key={g.slug}
                  href={`/genres/${g.slug}` as Route}
                  className="inline-flex h-8 items-center rounded-full border border-input px-3 hover:bg-muted"
                >
                  {g.name}
                </Link>
              ),
            )}
          </nav>
        );
      })()}

      {sets.length === 0 ? (
        <p className="mt-8 text-muted-foreground">
          No published {name} sets yet. Editors add genres when they check a set.
        </p>
      ) : (
        <div className="mt-8 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-labelledby="genre-sets">
            <h2 id="genre-sets" className="sr-only">
              {name} sets
            </h2>
            <EmbedNotice className="mb-3" />
            <ol className="overflow-hidden rounded-2xl border border-border bg-card px-3 sm:px-5">
              {sets.map((set) => (
                <li key={set.slug} className="border-b border-border last:border-0">
                  <SetRow set={set} queue={queue} detail={setDetail(set)} />
                </li>
              ))}
            </ol>
            <Pagination base={`/genres/${slug}`} page={page} hasMore={hasMore} />
          </section>
          {page === 1 ? (
            <div className="space-y-8">
              {artists.length > 0 ? (
                <section aria-labelledby="genre-artists">
                  <h2 id="genre-artists" className="text-xl font-bold">
                    Artists
                  </h2>
                  <ul className="mt-3 divide-y divide-border border-y border-border">
                    {artists.map((artist) => (
                      <li key={artist.slug} className="flex justify-between gap-3 py-2.5">
                        <Link
                          href={`/artists/${artist.slug}` as Route}
                          className="font-semibold hover:text-primary hover:underline"
                        >
                          {artist.name}
                        </Link>
                        <span className="tabular text-sm text-muted-foreground">
                          {artist.sets} {artist.sets === 1 ? "set" : "sets"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {tracks.length > 0 ? (
                <section aria-labelledby="genre-tracks">
                  <h2 id="genre-tracks" className="text-xl font-bold">
                    Most played tracks
                  </h2>
                  <ol className="mt-3 divide-y divide-border border-y border-border">
                    {tracks.map((track, index) => (
                      <li key={track.slug} className="flex gap-3 py-2.5">
                        <span className="tabular w-6 shrink-0 font-bold">{index + 1}</span>
                        <span className="min-w-0 flex-1">
                          <Link
                            href={`/tracks/${track.slug}` as Route}
                            className="font-semibold hover:text-primary hover:underline"
                          >
                            {track.title}
                            {track.version ? ` (${track.version})` : ""}
                          </Link>
                          <span className="block truncate text-sm text-muted-foreground">
                            {track.artist}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </section>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
