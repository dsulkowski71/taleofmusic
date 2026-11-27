import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { isDatabaseConfigured } from "@/config/env.server";
import { serializeJsonLd } from "@/features/dj-sets/seo";
import { buildBreadcrumbJsonLd } from "@/features/occasions/json-ld";
import { absoluteUrl, buildMetadata } from "@/lib/seo/metadata";
import {
  findShow,
  MIN_EPISODES_FOR_SHOW,
  showEpisodes,
  showSlug,
} from "@/server/catalog/radio-shows";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const load = cache(async (slug: string) => {
  const show = findShow(slug);
  if (!show) return null;
  const episodes = isDatabaseConfigured() ? await showEpisodes(getDb(), show) : [];
  return { show, episodes };
});

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load((await params).slug);
  if (!data) return {};
  const { show, episodes } = data;
  const latest = episodes[0];
  return buildMetadata({
    title: `${show.name} Tracklists – All Episodes`,
    description: `Tracklists of ${show.name}${show.short ? ` (${show.short})` : ""}, hosted by ${show.host}: ${episodes.length} ${episodes.length === 1 ? "episode" : "episodes"}${latest ? `, latest ${latest.episode} with ${latest.performers || show.host}` : ""}.`,
    path: `/shows/${showSlug(show)}`,
    noIndex: episodes.length < MIN_EPISODES_FOR_SHOW,
  });
}

export default async function ShowPage({ params }: Props) {
  const data = await load((await params).slug);
  if (!data) notFound();
  const { show, episodes } = data;
  const url = absoluteUrl(`/shows/${showSlug(show)}`);
  const guests = [
    ...new Set(
      episodes.map((e) => e.performers).filter((p) => p && p !== show.host),
    ),
  ];

  return (
    <article className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
      {episodes.length >= MIN_EPISODES_FOR_SHOW ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd([
              buildBreadcrumbJsonLd([
                { name: "Home", url: absoluteUrl("/") },
                { name: "Radio shows", url: absoluteUrl("/shows") },
                { name: show.name, url },
              ]),
              {
                "@context": "https://schema.org",
                "@type": "RadioSeries",
                name: show.name,
                url,
                ...(show.short ? { alternateName: show.short } : {}),
                actor: { "@type": "Person", name: show.host },
                numberOfEpisodes: episodes.length,
                episode: episodes.slice(0, 50).map((e) => ({
                  "@type": "RadioEpisode",
                  name: e.title,
                  episodeNumber: e.episode,
                  url: absoluteUrl(`/sets/${e.setSlug}`),
                })),
              },
            ]),
          }}
        />
      ) : null}
      <header className="border-b border-border pb-8">
        <p className="text-sm font-semibold text-muted-foreground">
          <Link href="/shows" className="hover:text-primary hover:underline">
            Radio shows & podcasts
          </Link>
        </p>
        <h1 className="font-display mt-2 text-3xl leading-tight sm:text-5xl">{show.name}</h1>
        <p className="mt-3 text-lg">
          Hosted by <span className="font-semibold">{show.host}</span>
          {show.short ? <span className="text-muted-foreground"> · {show.short}</span> : null}
        </p>
        <p className="tabular mt-2 text-muted-foreground">
          {episodes.length} {episodes.length === 1 ? "episode" : "episodes"} with tracklists
          {guests.length > 0 ? ` · ${guests.length} guests` : ""}
        </p>
      </header>

      <section aria-labelledby="episodes-heading" className="mt-10">
        <h2 id="episodes-heading" className="text-xl font-bold">
          Episodes
        </h2>
        {episodes.length === 0 ? (
          <p className="mt-3 text-muted-foreground">No episodes on the site yet.</p>
        ) : (
          <ol className="mt-4 divide-y divide-border border-y border-border">
            {episodes.map((e) => (
              <li key={e.setSlug} className="flex items-baseline gap-4 py-3">
                <span className="tabular font-cue w-16 shrink-0 text-xl">{e.episode}</span>
                <span className="min-w-0 flex-1">
                  <Link
                    href={`/sets/${e.setSlug}` as Route}
                    className="font-semibold hover:text-primary hover:underline"
                  >
                    {e.performers || e.title}
                  </Link>
                  <span className="block text-sm text-muted-foreground">
                    {e.performedOn
                      ? dateFormatter.format(new Date(`${e.performedOn}T00:00:00Z`))
                      : null}
                    {e.performedOn ? " · " : ""}
                    {e.tracks} {e.tracks === 1 ? "track" : "tracks"}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </article>
  );
}
