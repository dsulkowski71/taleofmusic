"use client";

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
      className="tabular cursor-pointer text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {time}
    </button>
  );
}
