import type { Metadata, Route } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { isDatabaseConfigured } from "@/config/env.server";
import { serializeJsonLd } from "@/features/dj-sets/seo";
import { formatDay, OccasionSetList } from "@/features/occasions/components/occasion-set-list";
import { buildBreadcrumbJsonLd, buildOccasionEventJsonLd } from "@/features/occasions/json-ld";
import {
  editionName,
  editionSeoTitle,
  occasionDescription,
  placeLabel,
} from "@/features/occasions/seo";
import { absoluteUrl, buildMetadata } from "@/lib/seo/metadata";
import { getPublicEdition } from "@/server/catalog/occasion-pages";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

/** `year` is the edition's address within the festival: "2025" or "2025-weekend-2". */
type Props = { params: Promise<{ slug: string; year: string }> };

const lookupEdition = cache(async (slug: string, year: string) => {
  if (!isDatabaseConfigured()) return { kind: "not_found" as const };
  return getPublicEdition(getDb(), slug, year);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, year } = await params;
  const result = await lookupEdition(slug, year);
  if (result.kind !== "found")
    return { title: "Festival edition not found", robots: { index: false, follow: false } };
  const edition = result.page;
  const name = editionName(edition.festival.name, edition.year, edition.label);
  const where = placeLabel(edition.place);
  return buildMetadata({
    title: editionSeoTitle(name),
    description: occasionDescription({
      name,
      sets: edition.sets.length,
      extra: where ? `Played at ${where}.` : undefined,
    }),
    path: `/festivals/${edition.festival.slug}/${edition.slug}`,
    noIndex: !edition.indexable,
    follow: true,
  });
}

export default async function FestivalEditionPage({ params }: Props) {
  const { slug, year } = await params;
  const result = await lookupEdition(slug, year);
  if (result.kind === "redirect") permanentRedirect(result.path as Route);
  if (result.kind === "not_found") notFound();
  const edition = result.page;
  const name = editionName(edition.festival.name, edition.year, edition.label);
  const festivalPath = `/festivals/${edition.festival.slug}`;
  const url = absoluteUrl(`${festivalPath}/${edition.slug}`);
  const where = placeLabel(edition.place);

  const jsonLd = edition.indexable
    ? [
        buildOccasionEventJsonLd({
          type: "Festival",
          url,
          name,
          startDate: edition.startsOn,
          endDate: edition.endsOn,
          place: edition.place,
          sets: edition.sets,
        }),
        buildBreadcrumbJsonLd([
          { name: "Home", url: absoluteUrl("/") },
          { name: "Festivals", url: absoluteUrl("/festivals") },
          { name: edition.festival.name, url: absoluteUrl(festivalPath) },
          { name, url },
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
          { label: "Festivals", href: "/festivals" },
          { label: edition.festival.name, href: festivalPath as Route },
          { label: edition.label ? `${edition.year} ${edition.label}` : String(edition.year) },
        ]}
      />
      <header className="mt-6 border-b border-border pb-8">
        <h1 className="font-display max-w-4xl text-3xl leading-[1.05] text-balance sm:text-5xl">
          {name}
        </h1>
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          {edition.startsOn ? (
            <div>
              <dt className="text-muted-foreground">Dates</dt>
              <dd className="font-semibold">
                {formatDay(edition.startsOn)}
                {edition.endsOn && edition.endsOn !== edition.startsOn
                  ? ` – ${formatDay(edition.endsOn)}`
                  : null}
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
            <dd className="tabular font-semibold">{edition.sets.length}</dd>
          </div>
        </dl>
      </header>

      <section aria-labelledby="sets-heading" className="mt-10 max-w-4xl">
        <h2 id="sets-heading" className="mb-4 text-xl font-bold">
          DJ sets
        </h2>
        <OccasionSetList sets={edition.sets} />
      </section>
    </article>
  );
}
