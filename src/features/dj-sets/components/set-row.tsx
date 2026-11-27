import { Disc3 } from "lucide-react";
import type { Route } from "next";
import Image from "next/image";
import { sizedThumbnail } from "@/features/dj-sets/thumbnails";
import Link from "next/link";
import { setPlatforms } from "@/features/dj-sets/platforms";
import type { DjSetSummary } from "@/features/dj-sets/types";
import { PlayButton } from "@/features/player/play-button";
import type { PlayableSet } from "@/features/player/types";
import { cn } from "@/lib/utils";

const dayFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Right-hand detail for set lists: date, tracks and open IDs. */
export function setDetail(set: DjSetSummary): React.ReactNode {
  const parts = [
    set.performedOn ? dayFormatter.format(new Date(`${set.performedOn}T00:00:00Z`)) : null,
    `${set.trackCount} ${set.trackCount === 1 ? "track" : "tracks"}`,
  ].filter(Boolean);
  return (
    <>
      {parts.join(", ")}
      {set.unidentifiedCount > 0 ? (
        <span className="ml-2 rounded-full bg-signal px-2 py-0.5 text-xs font-bold text-black">
          {set.unidentifiedCount} ID
        </span>
      ) : null}
    </>
  );
}

/** The playable sets of a list, in order: what Prev and Next step through. */
export function playQueue(sets: (DjSetSummary | undefined)[]): PlayableSet[] {
  return sets.flatMap((set) => (set?.playable ? [set.playable] : []));
}

/**
 * One set as a wide row: rank (in charts), cover, name and performers, a detail on the right,
 * where to listen and a round Play button. The name links to the set page; the whole row is
 * clickable except the Play button and the platform links.
 */
export function SetRow({
  set,
  rank,
  detail,
  queue,
  headingLevel = "h3",
}: {
  set: DjSetSummary;
  rank?: number;
  /** Short text on the right, e.g. "1,204 plays" or "24 tracks". */
  detail?: React.ReactNode;
  queue?: PlayableSet[];
  headingLevel?: "h2" | "h3" | "p";
}) {
  const Heading = headingLevel;
  const cover = set.playable?.thumbnailUrl ?? null;
  return (
    <div className="group relative flex items-center gap-3 py-3 sm:gap-5">
      {rank !== undefined ? (
        <span className="tabular font-cue w-7 shrink-0 text-center text-3xl leading-none sm:w-12 sm:text-4xl">
          {rank}
        </span>
      ) : null}
      {cover ? (
        <Image
          src={sizedThumbnail(cover, "small")}
          alt=""
          width={88}
          height={88}
          unoptimized
          className="size-16 shrink-0 rounded-md object-cover sm:size-[88px]"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-16 shrink-0 items-center justify-center rounded-md bg-lilac text-black sm:size-[88px]"
        >
          <Disc3 className="size-7" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <Heading className="text-base leading-snug font-semibold text-balance sm:text-lg">
          <Link
            href={`/sets/${set.slug}` as Route}
            className="group-hover:text-primary after:absolute after:inset-0"
          >
            {set.displayTitle}
          </Link>
        </Heading>
        {set.artistNames.length > 0 ? (
          <p className="truncate text-sm text-muted-foreground">by {set.artistNames.join(", ")}</p>
        ) : null}
        {detail ? <p className="tabular text-sm sm:hidden">{detail}</p> : null}
      </div>
      {detail ? (
        <p className="tabular hidden shrink-0 text-sm font-semibold sm:block">{detail}</p>
      ) : null}
      {set.playable ? (
        <ul aria-label="Listen on" className="relative z-10 hidden shrink-0 gap-1 md:flex">
          {set.playable.sources.map((source) => (
            <li key={source.url}>
              <a
                href={source.url}
                target="_blank"
                rel="nofollow noopener noreferrer"
                className="rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-border hover:bg-muted"
              >
                {source.platformName}
              </a>
            </li>
          ))}
        </ul>
      ) : set.sources.length > 0 ? (
        <p className="hidden shrink-0 text-xs text-muted-foreground md:block">
          {set.sources.map((id) => setPlatforms[id].name).join(", ")}
        </p>
      ) : null}
      {set.playable ? (
        <PlayButton set={set.playable} queue={queue} />
      ) : (
        <span aria-hidden="true" className={cn("size-12 shrink-0 sm:size-14")} />
      )}
    </div>
  );
}
