import type { Route } from "next";
import Link from "next/link";
import { genreName } from "@/features/genres/genres";
import { cn } from "@/lib/utils";

/** Genre links shown on set, artist and track pages. */
export function GenreChips({
  genres,
  label = "Genres",
  className,
}: {
  genres: readonly string[];
  label?: string;
  className?: string;
}) {
  if (genres.length === 0) return null;
  return (
    <ul aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {genres.map((slug) => (
        <li key={slug}>
          <Link
            href={`/genres/${slug}` as Route}
            className="inline-flex h-8 items-center rounded-full bg-black px-3.5 text-sm font-semibold text-white hover:bg-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            {genreName(slug)}
          </Link>
        </li>
      ))}
    </ul>
  );
}
