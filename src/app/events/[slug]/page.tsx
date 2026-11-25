import type { Metadata, Route } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { isDatabaseConfigured } from "@/config/env.server";
import { serializeJsonLd } from "@/features/dj-sets/seo";
import { formatDay, OccasionSetList } from "@/features/occasions/components/occasion-set-list";
import { buildBreadcrumbJsonLd, buildOccasionEventJsonLd } from "@/features/occasions/json-ld";
import { eventSeoTitle, occasionDescription, placeLabel } from "@/features/occasions/seo";
import { absoluteUrl, buildMetadata } from "@/lib/seo/metadata";
import { getPublicEventBySlug } from "@/server/catalog/occasion-pages";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const lookupEvent = cache(async (slug: string) => {
  if (!isDatabaseConfigured()) return { kind: "not_found" as const };
  return getPublicEventBySlug(getDb(), slug);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const result = await lookupEvent(slug);
  if (result.kind !== "found")
    return { title: "Event not found", robots: { index: false, follow: false } };
  const event = result.page;
  const where = placeLabel(event.place);
  return buildMetadata({
    title: eventSeoTitle(event.name, event.startsOn),
    description: occasionDescription({
      name: event.name,
      sets: event.sets.length,
      extra:
        [event.startsOn ? formatDay(event.startsOn) : null, where].filter(Boolean).join(", ") ||
        undefined,
    }),
    path: `/events/${event.slug}`,
    noIndex: !event.indexable,
    follow: true,
  });
}

export default async function EventPage({ params }: Props) {
  const { slug } = await params;
  const result = await lookupEvent(slug);
  if (result.kind === "redirect") permanentRedirect(result.path as Route);
  if (result.kind === "not_found") notFound();
  const event = result.page;
  const url = absoluteUrl(`/events/${event.slug}`);
  const where = placeLabel(event.place);

  const jsonLd = event.indexable
    ? [
        buildOccasionEventJsonLd({
          type: "MusicEvent",
          url,
          name: event.name,
          startDate: event.startsOn,
          endDate: null,
          place: event.place,
          sets: event.sets,
        }),
        buildBreadcrumbJsonLd([
          { name: "Home", url: absoluteUrl("/") },
          { name: "Events", url: absoluteUrl("/events") },
          { name: event.name, url },
        ]),
      ].filter(Boolean)
    : null;

  return (
    <article className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      ) : null}
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Events", href: "/events" as Route },
          { label: event.name },
        ]}
      />
      <header className="mt-6 border-b border-border pb-8">
        <h1 className="font-display max-w-4xl text-3xl leading-[1.05] text-balance sm:text-5xl">
          {event.name}
        </h1>
        {event.aliases.length > 0 ? (
          <p className="mt-4 text-muted-foreground">
            Also known as <span className="text-foreground">{event.aliases.join(", ")}</span>
          </p>
        ) : null}
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          {event.startsOn ? (
            <div>
              <dt className="text-muted-foreground">Date</dt>
              <dd className="font-semibold">
                <time dateTime={event.startsOn}>{formatDay(event.startsOn)}</time>
              </dd>
            </div>
          ) : null}
          {where ? (
            <div>
              <dt className="text-muted-foreground">Venue</dt>
              <dd className="font-semibold">{where}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-muted-foreground">Sets</dt>
            <dd className="tabular font-semibold">{event.sets.length}</dd>
          </div>
        </dl>
      </header>

      <section aria-labelledby="sets-heading" className="mt-10 max-w-4xl">
        <h2 id="sets-heading" className="mb-4 text-xl font-bold">
          DJ sets
        </h2>
        <OccasionSetList sets={event.sets} />
      </section>
    </article>
  );
}
