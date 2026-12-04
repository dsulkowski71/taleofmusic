import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { isDatabaseConfigured } from "@/config/env.server";
import { siteConfig } from "@/config/site";
import { serializeJsonLd } from "@/features/dj-sets/seo";
import { NewsBody } from "@/features/news/components/news-body";
import { newsDate } from "@/features/news/components/news-card";
import { buildBreadcrumbJsonLd } from "@/features/occasions/json-ld";
import { absoluteUrl, buildMetadata } from "@/lib/seo/metadata";
import { getDb } from "@/server/db/client";
import { findPublishedNews } from "@/server/news/news";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const load = cache(async (slug: string) =>
  isDatabaseConfigured() ? findPublishedNews(getDb(), slug) : null,
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await load((await params).slug);
  if (!article) return {};
  return buildMetadata({
    title: article.title,
    description: article.lead,
    path: `/news/${article.slug}`,
    ogType: "article",
    shareKicker: "News",
    ...(article.coverImageUrl
      ? { image: { url: article.coverImageUrl, alt: article.coverAlt ?? article.title } }
      : {}),
  });
}

export default async function NewsArticlePage({ params }: Props) {
  const article = await load((await params).slug);
  if (!article) notFound();
  const url = absoluteUrl(`/news/${article.slug}`);
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: article.title,
      description: article.lead,
      url,
      mainEntityOfPage: url,
      ...(article.publishedAt ? { datePublished: article.publishedAt.toISOString() } : {}),
      dateModified: article.updatedAt.toISOString(),
      ...(article.coverImageUrl
        ? {
            image: [
              article.coverImageUrl.startsWith("/")
                ? absoluteUrl(article.coverImageUrl)
                : article.coverImageUrl,
            ],
          }
        : {}),
      author: { "@type": "Organization", name: article.authorName },
      publisher: { "@type": "Organization", name: siteConfig.name, url: absoluteUrl("/") },
    },
    buildBreadcrumbJsonLd([
      { name: "Home", url: absoluteUrl("/") },
      { name: "News", url: absoluteUrl("/news") },
      { name: article.title, url },
    ]),
  ];

  return (
    <article className="mx-auto max-w-3xl px-4 pt-10 pb-16 sm:px-6 sm:pt-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <Link href="/news" className="hover:text-primary">
          News
        </Link>
      </nav>
      <h1 className="mt-3 text-3xl leading-tight font-bold text-balance sm:text-4xl">
        {article.title}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {article.publishedAt ? (
          <time dateTime={article.publishedAt.toISOString()}>
            {newsDate.format(article.publishedAt)}
          </time>
        ) : null}
        {" · "}
        {article.authorName}
      </p>
      <p className="mt-6 text-xl leading-relaxed">{article.lead}</p>
      {article.coverImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={article.coverImageUrl}
          alt={article.coverAlt ?? ""}
          className="mt-8 aspect-[16/9] w-full rounded-xl object-cover"
        />
      ) : null}
      <div className="mt-8">
        <NewsBody text={article.body} />
      </div>
    </article>
  );
}
