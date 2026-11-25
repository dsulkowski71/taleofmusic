import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { isDatabaseConfigured } from "@/config/env.server";
import { serializeJsonLd } from "@/features/dj-sets/seo";
import { buildBreadcrumbJsonLd } from "@/features/occasions/json-ld";
import {
  editionName,
  festivalSeoTitle,
  occasionDescription,
  placeLabel,
} from "@/features/occasions/seo";
import { absoluteUrl, buildMetadata } from "@/lib/seo/metadata";
import { getPublicFestivalBySlug } from "@/server/catalog/occasion-pages";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const lookupFestival = cache(async (slug: string) => {
  if (!isDatabaseConfigured()) return { kind: "not_found" as const };
  return getPublicFestivalBySlug(getDb(), slug);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const result = await lookupFestival(slug);
  if (result.kind !== "found")
    return { title: "Festival not found", robots: { index: false, follow: false } };
  const festival = result.page;
  const sets = festival.editions.reduce((sum, e) => sum + e.sets, 0);
  return buildMetadata({
    title: festivalSeoTitle(festival.name),
    description: occasionDescription({
      name: festival.name,
      sets,
      extra: `${festival.editions.length} ${festival.editions.length === 1 ? "edition" : "editions"}.`,
    }),
    path: `/festivals/${festival.slug}`,
    noIndex: !festival.indexable,
    follow: true,
  });
}

export default async function FestivalPage({ params }: Props) {
  const { slug } = await params;
  const result = await lookupFestival(slug);
  if (result.kind === "redirect") permanentRedirect(result.path as Route);
  if (result.kind === "not_found") notFound();
  const festival = result.page;
  const url = absoluteUrl(`/festivals/${festival.slug}`);

  return (
    <article className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
      {festival.indexable ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(
              buildBreadcrumbJsonLd([
                { name: "Home", url: absoluteUrl("/") },
                { name: "Festivals", url: absoluteUrl("/festivals") },
                { name: festival.name, url },
              ]),
            ),
          }}
        />
      ) : null}
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Festivals", href: "/festivals" },
          { label: festival.name },
        ]}
      />
      <header className="mt-6 border-b border-border pb-8">
        <h1 className="font-display max-w-4xl text-3xl leading-[1.05] text-balance sm:text-5xl">
          {festival.name}
        </h1>
        {festival.aliases.length > 0 ? (
          <p className="mt-4 text-muted-foreground">
            Also known as <span className="text-foreground">{festival.aliases.join(", ")}</span>
          </p>
        ) : null}
      </header>

      <section aria-labelledby="editions-heading" className="mt-10 max-w-4xl">
        <h2 id="editions-heading" className="text-xl font-bold">
          Editions
        </h2>
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {festival.editions.map((edition) => (
            <li
              key={edition.slug}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
            >
              <span className="min-w-0">
                <Link
                  href={`/festivals/${festival.slug}/${edition.slug}` as Route}
                  className="font-semibold hover:text-primary"
                >
                  {editionName(festival.name, edition.year, edition.label)}
                </Link>
                {edition.place ? (
                  <span className="block text-sm text-muted-foreground">
                    {placeLabel(edition.place)}
                  </span>
                ) : null}
              </span>
              <span className="tabular shrink-0 text-sm text-muted-foreground">
                {edition.sets} {edition.sets === 1 ? "set" : "sets"}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
