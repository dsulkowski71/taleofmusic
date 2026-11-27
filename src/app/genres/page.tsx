import type { Route } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { GENRES } from "@/features/genres/genres";
import { buildMetadata } from "@/lib/seo/metadata";
import { getDb } from "@/server/db/client";
import { genreCounts } from "@/server/genres/genres";

export const dynamic = "force-dynamic";

const DESCRIPTION =
  "DJ sets with tracklists by genre — trance, techno, house, drum & bass, hardstyle and more.";

export async function generateMetadata() {
  const counts = isDatabaseConfigured() ? await genreCounts(getDb()) : [];
  return buildMetadata({
    title: "Genres",
    description: DESCRIPTION,
    path: "/genres",
    noIndex: counts.length === 0,
    follow: true,
  });
}

export default async function GenresPage() {
  const counts = isDatabaseConfigured() ? await genreCounts(getDb()) : [];
  const withSets = new Map(counts.map((c) => [c.slug, c.sets]));
  const empty = GENRES.filter((g) => !withSets.has(g.slug));

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6 sm:pt-16">
      <PageHeader title="Genres" description={DESCRIPTION} />
      {counts.length > 0 ? (
        <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {GENRES.filter((g) => g.parent === null).flatMap((main) => {
            const subs = GENRES.filter((g) => g.parent === main.slug && withSets.has(g.slug));
            const total =
              (withSets.get(main.slug) ?? 0) +
              subs.reduce((sum, g) => sum + (withSets.get(g.slug) ?? 0), 0);
            if (total === 0) return [];
            return [
              <li key={main.slug} className="flex flex-col rounded-2xl bg-black p-6 text-white">
                <Link
                  href={`/genres/${main.slug}` as Route}
                  className="flex items-end justify-between gap-4 hover:text-lilac focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                >
                  <span className="font-display text-2xl leading-tight">{main.name}</span>
                  <span className="tabular shrink-0 text-sm text-white/75">
                    {total} {total === 1 ? "set" : "sets"}
                  </span>
                </Link>
                {subs.length > 0 ? (
                  <ul aria-label={`${main.name} styles`} className="mt-4 flex flex-wrap gap-2">
                    {subs.map((sub) => (
                      <li key={sub.slug}>
                        <Link
                          href={`/genres/${sub.slug}` as Route}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/30 px-3 text-sm hover:bg-white hover:text-black"
                        >
                          {sub.name}
                          <span className="tabular opacity-70">{withSets.get(sub.slug)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>,
            ];
          })}
        </ul>
      ) : (
        <p className="mt-8 text-muted-foreground">
          No genres yet: they appear once editors tag published sets.
        </p>
      )}
      {empty.length > 0 ? (
        <section aria-labelledby="no-sets-yet" className="mt-12">
          <h2 id="no-sets-yet" className="text-lg font-bold">
            No sets yet
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {empty.map((genre) => (
              <li key={genre.slug}>
                <Link
                  href={`/genres/${genre.slug}` as Route}
                  className="inline-flex h-9 items-center rounded-full border border-input px-4 text-sm hover:bg-muted"
                >
                  {genre.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
