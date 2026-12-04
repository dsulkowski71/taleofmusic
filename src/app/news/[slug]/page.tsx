import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { isDatabaseConfigured } from "@/config/env.server";
import { siteConfig } from "@/config/site";
import { serializeJsonLd } from "@/features/dj-sets/seo";
import { SetTile } from "@/features/home/components/set-tile";
import {
  firstPicture,
  NewsBody,
  newsFaq,
  newsHeadings,
  readingMinutes,
  withoutPicture,
} from "@/features/news/components/news-body";
import { NewsCard, newsDate } from "@/features/news/components/news-card";
import { buildBreadcrumbJsonLd } from "@/features/occasions/json-ld";
import { absoluteUrl, buildMetadata } from "@/lib/seo/metadata";
import { getDb } from "@/server/db/client";
import { findPublishedNews, listPublishedNews } from "@/server/news/news";
import { newsRelated, type NewsRelated } from "@/server/news/related";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const load = cache(async (slug: string) => {
  if (!isDatabaseConfigured()) return null;
  const db = getDb();
  const article = await findPublishedNews(db, slug);
  if (!article) return null;
  const [related, more] = await Promise.all([
    newsRelated(db, `${article.title}\n${article.lead}\n${article.body}`).catch(
      (error: unknown): NewsRelated => {
        console.error("[news] related", error);
        return { festivals: [], artists: [], sets: [] };
      },
    ),
    listPublishedNews(db, 4).catch(() => []),
  ]);
  // The main picture: the chosen one, else the first picture in the text (then shown only once).
  const inText = article.coverImageUrl ? null : firstPicture(article.body);
  const cover = article.coverImageUrl
    ? { src: article.coverImageUrl, alt: article.coverAlt ?? "" }
    : inText;
  const body = inText ? withoutPicture(article.body, inText.src) : article.body;
  return {
    article,
    cover,
    body,
    related,
    more: more.filter((item) => item.id !== article.id).slice(0, 3),
  };
});

const absolute = (src: string) => (src.startsWith("/") ? absoluteUrl(src) : src);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load((await params).slug);
  if (!data) return {};
  const { article, cover } = data;
  return buildMetadata({
    title: article.title,
    description: article.lead,
    path: `/news/${article.slug}`,
    ogType: "article",
    shareKicker: "News",
    ...(cover ? { image: { url: absolute(cover.src), alt: cover.alt || article.title } } : {}),
  });
}

export default async function NewsArticlePage({ params }: Props) {
  const data = await load((await params).slug);
  if (!data) notFound();
  const { article, cover, body, related, more } = data;
  const url = absoluteUrl(`/news/${article.slug}`);
  const headings = newsHeadings(body);
  const minutes = readingMinutes(body);
  const faq = newsFaq(body);
  const published = article.publishedAt ? new Date(article.publishedAt) : null;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: article.title,
      description: article.lead,
      url,
      mainEntityOfPage: url,
      ...(published ? { datePublished: published.toISOString() } : {}),
      dateModified: new Date(article.updatedAt).toISOString(),
      ...(cover ? { image: [absolute(cover.src)] } : {}),
      author: { "@type": "Organization", name: article.authorName },
      publisher: { "@type": "Organization", name: siteConfig.name, url: absoluteUrl("/") },
      ...(related.festivals.length + related.artists.length > 0
        ? {
            about: [
              ...related.festivals.map((f) => ({
                "@type": "Festival",
                name: f.name,
                url: absoluteUrl(`/festivals/${f.slug}`),
              })),
              ...related.artists.map((a) => ({
                "@type": "MusicGroup",
                name: a.name,
                url: absoluteUrl(`/artists/${a.slug}`),
              })),
            ],
          }
        : {}),
    },
    ...(faq.length >= 2
      ? [
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faq.map((item) => ({
              "@type": "Question",
              name: item.question,
              acceptedAnswer: { "@type": "Answer", text: item.answer },
            })),
          },
        ]
      : []),
    buildBreadcrumbJsonLd([
      { name: "Home", url: absoluteUrl("/") },
      { name: "News", url: absoluteUrl("/news") },
      { name: article.title, url },
    ]),
  ];

  return (
    <article className="pb-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <header className="mx-auto max-w-4xl px-4 pt-10 text-center sm:px-6 sm:pt-14">
        <Link
          href="/news"
          className="text-sm font-bold tracking-[0.12em] text-primary uppercase hover:underline"
        >
          News
        </Link>
        <h1 className="mx-auto mt-4 max-w-[22ch] text-4xl leading-[1.05] font-bold text-balance sm:text-5xl lg:text-6xl">
          {article.title}
        </h1>
        <p className="mx-auto mt-5 max-w-[60ch] text-lg leading-relaxed text-muted-foreground sm:text-xl">
          {article.lead}
        </p>
        <p className="mt-6 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{article.authorName}</span>
          {published ? (
            <>
              {" · "}
              <time dateTime={published.toISOString()}>{newsDate.format(published)}</time>
            </>
          ) : null}
          {` · ${minutes} min read`}
        </p>
      </header>

      {cover ? (
        <figure className="mx-auto mt-10 max-w-6xl px-4 sm:px-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={cover.src}
            alt={cover.alt}
            fetchPriority="high"
            className="aspect-[16/9] w-full rounded-2xl object-cover shadow-sm"
          />
          {cover.alt ? (
            <figcaption className="mt-2 text-sm text-muted-foreground">{cover.alt}</figcaption>
          ) : null}
        </figure>
      ) : null}

      <div className="mx-auto mt-12 grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="mx-auto w-full max-w-[42rem] min-w-0">
          <NewsBody text={body} skipTitle={article.title} />
        </div>

        <aside className="space-y-8 lg:sticky lg:top-24 lg:self-start">
          {headings.length >= 3 ? (
            <nav aria-labelledby="toc-heading" className="rounded-xl border border-border p-5">
              <h2
                id="toc-heading"
                className="text-xs font-bold tracking-[0.12em] text-muted-foreground uppercase"
              >
                In this article
              </h2>
              <ol className="mt-3 space-y-2 text-sm">
                {headings.map((heading) => (
                  <li key={heading.id}>
                    <a href={`#${heading.id}`} className="hover:text-primary hover:underline">
                      {heading.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}
          <Mentions title="Festivals in this story" base="/festivals" items={related.festivals} />
          <Mentions title="Artists in this story" base="/artists" items={related.artists} />
        </aside>
      </div>

      {related.sets.length > 0 ? (
        <section
          aria-labelledby="story-sets-heading"
          className="mx-auto mt-16 max-w-6xl px-4 sm:px-6"
        >
          <h2 id="story-sets-heading" className="text-2xl font-bold sm:text-3xl">
            Sets from this story
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            DJ sets with tracklists from the festivals and artists in this article.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {related.sets.map((set) => (
              <SetTile key={set.slug} set={set} />
            ))}
          </div>
        </section>
      ) : null}

      {more.length > 0 ? (
        <section
          aria-labelledby="more-news-heading"
          className="mx-auto mt-16 max-w-6xl px-4 sm:px-6"
        >
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="more-news-heading" className="text-2xl font-bold sm:text-3xl">
              More news
            </h2>
            <Link href="/news" className="font-semibold hover:text-primary hover:underline">
              All news
            </Link>
          </div>
          <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {more.map((item) => (
              <NewsCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      ) : null}
    </article>
  );
}

function Mentions({
  title,
  base,
  items,
}: {
  title: string;
  base: string;
  items: { name: string; slug: string }[];
}) {
  if (items.length === 0) return null;
  return (
    <section>
      <h2 className="text-xs font-bold tracking-[0.12em] text-muted-foreground uppercase">
        {title}
      </h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item.slug}>
            <Link
              href={`${base}/${item.slug}` as Route}
              className="inline-flex rounded-full border border-border px-3 py-1 text-sm font-semibold hover:border-primary hover:text-primary"
            >
              {item.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
