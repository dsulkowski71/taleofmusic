import { Disc3 } from "lucide-react";
import type { Route } from "next";
import Image from "next/image";
import { isLetterboxed, sizedThumbnail } from "@/features/dj-sets/thumbnails";
import { cn } from "@/lib/utils";
import Link from "next/link";
import type { DjSetSummary } from "@/features/dj-sets/types";
import { genreName } from "@/features/genres/genres";
import { EmbedNotice } from "@/features/player/embed-notice";
import { PlayButton } from "@/features/player/play-button";

/** Cover colours for sets without a thumbnail, picked from the slug so a set keeps its colour. */
const FALLBACKS = ["#5b3df5", "#f03c00", "#111111", "#1f7a5c", "#c9c0ff"] as const;

function fallbackColour(slug: string): string {
  let hash = 0;
  for (const char of slug) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return FALLBACKS[hash % FALLBACKS.length] ?? FALLBACKS[0];
}

/**
 * A set as a square cover card, like the shelves on music sites: cover with a Play button,
 * name and performers underneath. The whole card opens the set.
 */
export function SetTile({
  set,
  note,
  priority = false,
}: {
  set: DjSetSummary;
  note?: string;
  /** The first covers on the page: loaded right away (they are the largest thing on screen). */
  priority?: boolean;
}) {
  const original = set.playable?.thumbnailUrl ?? null;
  const cover = original ? sizedThumbnail(original, "medium") : null;
  const colour = fallbackColour(set.slug);
  const genre = set.genres?.[0];
  return (
    <article className="group relative min-w-0">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-muted shadow-sm ring-1 ring-black/5">
        {cover ? (
          <Image
            src={cover}
            alt=""
            fill
            unoptimized
            priority={priority}
            sizes="(min-width: 1024px) 220px, 50vw"
            className={cn(
              "object-cover transition-transform duration-300",
              isLetterboxed(cover)
                ? "scale-[1.34] group-hover:scale-[1.4]"
                : "group-hover:scale-105",
            )}
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-full w-full items-end p-3 text-white"
            style={{ backgroundColor: colour }}
          >
            <Disc3 className="size-8 opacity-80" />
          </span>
        )}
        {set.unidentifiedCount > 0 ? (
          <span className="absolute top-2 left-2 rounded-full bg-signal px-2 py-0.5 text-xs font-bold text-black">
            {set.unidentifiedCount} ID
          </span>
        ) : null}
        {set.playable ? (
          <span className="absolute right-2 bottom-2 z-10 [&>a]:border-0 [&>a]:bg-white [&>a]:text-black [&>a]:shadow-lg [&>a:hover]:bg-primary [&>a:hover]:text-white">
            <PlayButton set={set.playable} size="sm" />
          </span>
        ) : null}
      </div>
      <h3 className="mt-2 line-clamp-2 text-sm leading-snug font-semibold">
        <Link
          href={`/sets/${set.slug}` as Route}
          className="group-hover:text-primary after:absolute after:inset-0"
        >
          {set.displayTitle}
        </Link>
      </h3>
      <p className="truncate text-sm text-muted-foreground">
        {note ?? (genre ? genreName(genre) : set.artistNames.join(", "))}
      </p>
    </article>
  );
}

/** A titled grid of cover cards ("shelf"), full rows of 2 / 3 / 4 / 6 by screen width. */
export function Shelf({
  id,
  title,
  href,
  children,
}: {
  id: string;
  title: string;
  href?: Route;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={id} className="text-xl font-bold sm:text-2xl">
          {title}
        </h2>
        {href ? (
          <Link href={href} className="shrink-0 text-sm font-semibold text-primary hover:underline">
            See all
          </Link>
        ) : null}
      </div>
      <EmbedNotice className="mt-1" />
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {children}
      </div>
    </section>
  );
}
