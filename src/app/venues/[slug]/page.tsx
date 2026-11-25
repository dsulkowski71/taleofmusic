import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { isDatabaseConfigured } from "@/config/env.server";
import { serializeJsonLd } from "@/features/dj-sets/seo";
import { formatDay, OccasionSetList } from "@/features/occasions/components/occasion-set-list";
import { buildBreadcrumbJsonLd } from "@/features/occasions/json-ld";
import { editionName, occasionDescription, placeLabel } from "@/features/occasions/seo";
import { absoluteUrl, buildMetadata } from "@/lib/seo/metadata";
import { getPublicVenueBySlug } from "@/server/catalog/occasion-pages";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const lookupVenue = cache(async (slug: string) => {
  if (!isDatabaseConfigured()) return { kind: "not_found" as const };
  return getPublicVenueBySlug(getDb(), slug);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const result = await lookupVenue(slug);
  if (result.kind !== "found")
    return { title: "Venue not found", robots: { index: false, follow: false } };
  const venue = result.page;
  const label = placeLabel(venue) ?? venue.name;
  return buildMetadata({
    title: `${label} DJ Sets & Tracklists`,
    description: occasionDescription({ name: label, sets: venue.sets.length }),
    path: `/venues/${venue.slug}`,
    noIndex: !venue.indexable,
    follow: true,
  });
}

export default async function VenuePage({ params }: Props) {
  const { slug } = await params;
  const result = await lookupVenue(slug);
  if (result.kind === "redirect") permanentRedirect(result.path as Route);
  if (result.kind === "not_found") notFound();
  const venue = result.page;
  const where = [venue.city, venue.countryCode].filter(Boolean).join(", ");

  return (
    <article className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
      {venue.indexable ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(
              buildBreadcrumbJsonLd([
                { name: "Home", url: absoluteUrl("/") },
                { name: venue.name, url: absoluteUrl(`/venues/${venue.slug}`) },
              ]),
            ),
          }}
        />
      ) : null}
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: venue.name }]} />
      <header className="mt-6 border-b border-border pb-8">
        <h1 className="font-display max-w-4xl text-3xl leading-[1.05] text-balance sm:text-5xl">
          {venue.name}
        </h1>
        {where ? <p className="mt-4 text-lg text-muted-foreground">{where}</p> : null}
        {venue.aliases.length > 0 ? (
          <p className="mt-2 text-muted-foreground">
            Also known as <span className="text-foreground">{venue.aliases.join(", ")}</span>
          </p>
        ) : null}
      </header>

      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="sets-heading">
          <h2 id="sets-heading" className="mb-4 text-xl font-bold">
            DJ sets
          </h2>
          <OccasionSetList sets={venue.sets} />
        </section>
        {venue.editions.length + venue.events.length > 0 ? (
          <section aria-labelledby="occasions-heading">
            <h2 id="occasions-heading" className="text-xl font-bold">
              Festivals and events
            </h2>
            <ul className="mt-4 divide-y divide-border border-y border-border">
              {venue.editions.map((edition) => (
                <li key={edition.path} className="py-3">
                  <Link href={edition.path as Route} className="font-semibold hover:text-primary">
                    {editionName(edition.name, edition.year, edition.label)}
                  </Link>
                </li>
              ))}
              {venue.events.map((event) => (
                <li key={event.slug} className="flex items-baseline justify-between gap-4 py-3">
                  <Link
                    href={`/events/${event.slug}` as Route}
                    className="font-semibold hover:text-primary"
                  >
                    {event.name}
                  </Link>
                  {event.startsOn ? (
                    <time
                      dateTime={event.startsOn}
                      className="tabular text-sm text-muted-foreground"
                    >
                      {formatDay(event.startsOn)}
                    </time>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </article>
  );
}
