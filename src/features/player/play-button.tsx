"use client";

import { Play } from "lucide-react";
import { usePlayer } from "@/features/player/player";
import type { PlayableSet } from "@/features/player/types";
import { cn } from "@/lib/utils";

/**
 * Round Play button for a set in a list. The set plays in the player bar at the bottom of
 * the page; the list it sits in becomes what Prev and Next step through.
 */
export function PlayButton({
  set,
  queue,
  size = "md",
  className,
}: {
  set: PlayableSet;
  queue?: PlayableSet[];
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const { current, play } = usePlayer();
  const playing = current?.slug === set.slug;
  return (
    <button
      type="button"
      onClick={() => play(set, queue)}
      aria-pressed={playing}
      aria-label={playing ? `Now playing: ${set.title}` : `Play ${set.title}`}
      className={cn(
        "relative z-10 inline-flex shrink-0 items-center justify-center rounded-full border-2 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
        size === "sm" && "size-10",
        size === "md" && "size-12 sm:size-14",
        size === "lg" && "size-16",
        playing
          ? "border-primary bg-primary text-primary-foreground"
          : "border-foreground bg-transparent text-foreground hover:border-primary hover:bg-primary hover:text-primary-foreground",
        className,
      )}
    >
      {playing ? (
        <span aria-hidden="true" className="flex h-4 items-end gap-0.5">
          <span className="eq-bar h-full w-1 rounded-sm bg-current" />
          <span className="eq-bar h-full w-1 rounded-sm bg-current [animation-delay:-0.4s]" />
          <span className="eq-bar h-full w-1 rounded-sm bg-current [animation-delay:-0.8s]" />
        </span>
      ) : (
        <Play aria-hidden="true" className="ml-0.5 size-[45%] fill-current" />
      )}
    </button>
  );
}
