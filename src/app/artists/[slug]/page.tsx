import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { isDatabaseConfigured } from "@/config/env.server";
import { buildArtistJsonLd } from "@/features/artists/json-ld";
import { artistDescription, artistSeoTitle } from "@/features/artists/seo";
import { serializeJsonLd } from "@/features/dj-sets/seo";
import { buildBreadcrumbJsonLd } from "@/features/occasions/json-ld";
import { absoluteUrl, buildMetadata } from "@/lib/seo/metadata";
import { getPublicArtistBySlug, type PublicArtistLookup } from "@/server/catalog/artists";
import { getDb } from "@/server/db/client";
import { GenreChips } from "@/features/genres/components/genre-chips";
import { artistGenres } from "@/server/genres/genres";
import { artistTopTracks, playsWith } from "@/server/catalog/related";
import { RelatedTracks } from "@/features/tracks/components/related-tracks";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const lookupArtist = cache(async (slug: string): Promise<PublicArtistLookup> => {
  if (!isDatabaseConfigured()) return { kind: "not_found" };
  return getPublicArtistBySlug(getDb(), slug);
});

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const roleLabels: Record<string, string> = {
  main: "",
  featured: "featuring",
  remixer: "remix",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const result = await lookupArtist(slug);
  if (result.kind !== "found")
    return { title: "Artist not found", robots: { index: false, follow: false } };
  const { artist } = result;
  return buildMetadata({
    title: artistSeoTitle(artist.name),
    description: artistDescription({
      name: artist.name,
      sets: artist.sets.length,
      tracks: artist.tracks.length,
    }),
    path: `/artists/${artist.slug}`,
    noIndex: !artist.indexable,
    follow: true,
    ogType: "profile",
    shareKicker: "DJ sets and tracklists",
  });
}

export default async function ArtistPage({ params }: Props) {
  const { slug } = await params;
  const result = await lookupArtist(slug);
  if (result.kind === "redirect") permanentRedirect(`/artists/${result.slug}` as Route);
  if (result.kind === "not_found") notFound();
  const { artist } = result;
  const [genres, topTracks, partners] = await Promise.all([
    artistGenres(getDb(), artist.id),
    artistTopTracks(getDb(), artist.id),
    playsWith(getDb(), artist.id),
  ]);

  const url = absoluteUrl(`/artists/${artist.slug}`);
  const jsonLd = artist.indexable
    ? buildArtistJsonLd({
        url,
        name: artist.name,
        aliases: artist.aliases,
        sets: artist.sets.map((set) => ({
          url: absoluteUrl(`/sets/${set.slug}`),
          name: set.displayTitle,
        })),
      })
    : null;

  return (
    <article className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd([
              jsonLd,
              buildBreadcrumbJsonLd([
                { name: "Home", url: absoluteUrl("/") },
                { name: "Artists", url: absoluteUrl("/artists") },
                { name: artist.name, url },
              ]),
            ]),
          }}
        />
      ) : null}
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Artists", href: "/artists" },
          { label: artist.name },
        ]}
      />

      <header className="mt-6 border-b border-border pb-8">
        <h1 className="font-display max-w-4xl text-3xl leading-[1.05] text-balance sm:text-5xl">
          {artist.name}
        </h1>
        <GenreChips genres={genres} className="mt-4" />
        {artist.aliases.length > 0 ? (
          <p className="mt-4 text-muted-foreground">
            Also known as <span className="text-foreground">{artist.aliases.join(", ")}</span>
          </p>
        ) : null}
      </header>

      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="sets-heading">
          <h2 id="sets-heading" className="text-xl font-bold">
            DJ sets
          </h2>
          {artist.sets.length === 0 ? (
            <p className="mt-4 text-muted-foreground">
              No published sets by {artist.name} yet. Their tracks appear in sets by other DJs.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border border-y border-border">
              {artist.sets.map((set) => (
                <li
                  key={set.slug}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
                >
                  <Link
                    href={`/sets/${set.slug}` as Route}
                    className="font-semibold hover:text-primary"
                  >
                    {set.displayTitle}
                  </Link>
                  {set.performedOn ? (
                    <time
                      dateTime={set.performedOn}
                      className="tabular text-sm text-muted-foreground"
                    >
                      {dateFormatter.format(new Date(`${set.performedOn}T00:00:00Z`))}
                    </time>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="tracks-heading">
          <h2 id="tracks-heading" className="text-xl font-bold">
            Tracks
          </h2>
          {artist.tracks.length === 0 ? (
            <p className="mt-4 text-muted-foreground">No verified tracks by {artist.name} yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-border border-y border-border">
              {artist.tracks.map((track) => (
                <li
                  key={`${track.slug}-${track.role}`}
                  className="flex items-baseline justify-between gap-4 py-3"
                >
                  <span className="min-w-0">
                    <Link
                      href={`/tracks/${track.slug}` as Route}
                      className="font-semibold hover:text-primary"
                    >
                      {track.title}
                    </Link>
                    {track.version ? (
                      <span className="text-muted-foreground"> ({track.version})</span>
                    ) : null}
                    {roleLabels[track.role] ? (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {roleLabels[track.role]}
                      </span>
                    ) : null}
                  </span>
                  <span className="tabular shrink-0 text-sm text-muted-foreground">
                    {track.plays} {track.plays === 1 ? "play" : "plays"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <RelatedTracks
          id="plays-heading"
          title={`Tracks ${artist.name} plays most`}
          tracks={topTracks}
          countLabel={(n) => `${n} ${n === 1 ? "set" : "sets"}`}
        />

        {partners.length > 0 ? (
          <section aria-labelledby="partners-heading">
            <h2 id="partners-heading" className="text-xl font-bold">
              Plays b2b with
            </h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {partners.map((partner) => (
                <li key={partner.slug}>
                  <Link
                    href={`/artists/${partner.slug}` as Route}
                    className="inline-flex h-9 items-center gap-2 rounded-full border border-input px-4 text-sm font-semibold hover:bg-muted"
                  >
                    {partner.name}
                    <span className="tabular text-muted-foreground">{partner.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </article>
  );
}
