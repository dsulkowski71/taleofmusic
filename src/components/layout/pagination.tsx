import type { Route } from "next";
import Link from "next/link";
import { pagePath } from "@/lib/paging/page-param";

/** Previous / next links for public lists (plain links, crawlable and usable without JS). */
export function Pagination({
  base,
  page,
  hasMore,
}: {
  base: string;
  page: number;
  hasMore: boolean;
}) {
  if (page === 1 && !hasMore) return null;
  return (
    <nav aria-label="Pages" className="mt-8 flex items-center gap-4 text-sm">
      {page > 1 ? (
        <Link
          href={pagePath(base, page - 1) as Route}
          rel="prev"
          className="font-semibold text-primary underline"
        >
          Previous page
        </Link>
      ) : null}
      <span className="text-muted-foreground">Page {page}</span>
      {hasMore ? (
        <Link
          href={pagePath(base, page + 1) as Route}
          rel="next"
          className="font-semibold text-primary underline"
        >
          Next page
        </Link>
      ) : null}
    </nav>
  );
}
