import { Play } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { PlayableSet } from "@/features/player/types";
import { cn } from "@/lib/utils";

/**
 * Round Play button for a set in a list: opens the set page and starts it in the player at
 * the top, next to its tracklist and IDs.
 */
export function PlayButton({
  set,
  size = "md",
  className,
}: {
  set: PlayableSet;
  /** Kept for list callers; the set page plays one set at a time. */
  queue?: PlayableSet[];
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <Link
      href={`/sets/${set.slug}?play=1` as Route}
      aria-label={`Play ${set.title}`}
      className={cn(
        "relative z-10 inline-flex shrink-0 items-center justify-center rounded-full border-2 border-foreground text-foreground transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
        size === "sm" && "size-10",
        size === "md" && "size-12 sm:size-14",
        size === "lg" && "size-16",
        className,
      )}
    >
      <Play aria-hidden="true" className="ml-0.5 size-[45%] fill-current" />
    </Link>
  );
}
