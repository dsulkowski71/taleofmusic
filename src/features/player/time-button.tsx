"use client";

import { Play } from "lucide-react";
import { usePlayer } from "@/features/player/player";
import type { PlayableSet } from "@/features/player/types";

/** A tracklist time: plays the set on this page, in the player bar, from that moment. */
export function TimeButton({
  set,
  seconds,
  time,
  track,
}: {
  set: PlayableSet;
  seconds: number;
  /** Formatted time, e.g. "7:50". */
  time: string;
  /** Row label for screen readers, e.g. "track 3". */
  track: string;
}) {
  const { playFrom } = usePlayer();
  return (
    <button
      type="button"
      onClick={() => playFrom(set, seconds)}
      aria-label={`Play ${track} from ${time}`}
      title="Play from here"
      className="group/time inline-flex cursor-pointer items-center gap-1.5 text-primary focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span
        aria-hidden="true"
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground group-hover/time:bg-foreground"
      >
        <Play className="ml-px size-3 fill-current" />
      </span>
      <span className="tabular group-hover/time:underline">{time}</span>
    </button>
  );
}
