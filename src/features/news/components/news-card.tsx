import type { Route } from "next";
import Link from "next/link";
import type { NewsSummary } from "@/server/news/news";

export const newsDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Warsaw",
});

/** One article in a list: picture (if any), date, title and lead. */
export function NewsCard({ item, headingLevel = 3 }: { item: NewsSummary; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  // Cached home lists come back with dates as text.
  const published = item.publishedAt ? new Date(item.publishedAt) : null;
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card">
      {item.coverImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.coverImageUrl}
          alt={item.coverAlt ?? ""}
          loading="lazy"
          className="aspect-[16/9] w-full object-cover"
        />
      ) : null}
      <div className="flex flex-1 flex-col p-4">
        {published ? (
          <time dateTime={published.toISOString()} className="text-sm text-muted-foreground">
            {newsDate.format(published)}
          </time>
        ) : null}
        <Heading className="mt-1 text-lg leading-snug font-bold">
          <Link
            href={`/news/${item.slug}` as Route}
            className="after:absolute after:inset-0 group-hover:text-primary focus-visible:outline-none"
          >
            {item.title}
          </Link>
        </Heading>
        <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{item.lead}</p>
      </div>
    </article>
  );
}
