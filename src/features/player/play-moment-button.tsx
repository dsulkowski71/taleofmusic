"use client";

import { Play } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePlayer } from "@/features/player/player";
import type { PlayableSet } from "@/features/player/types";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import { cn } from "@/lib/utils";

/**
 * Round Play for a moment of a set: plays it on this page (NowPlayingPanel shows it), or,
 * when the set can't be embedded, opens the set at that moment.
 */
export function PlayMomentButton({
  set,
  slug,
  title,
  seconds,
  className,
}: {
  set: PlayableSet | null;
  slug: string;
  title: string;
  seconds: number;
  className?: string;
}) {
  const { current, seek, playFrom } = usePlayer();
  const time = formatTimestamp(seconds);
  const playing = current?.slug === slug && seek?.seconds === seconds;
  const look = cn(
    "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
    playing ? "bg-primary" : "bg-black hover:bg-primary",
    className,
  );
  const icon = <Play aria-hidden="true" className="ml-0.5 size-4 fill-current" />;
  if (!set) {
    return (
      <Link
        href={`/sets/${slug}?play=1&t=${seconds}` as Route}
        aria-label={`Play ${title} from ${time}`}
        className={look}
      >
        {icon}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={() => playFrom(set, seconds)}
      aria-label={`Play ${title} from ${time}`}
      aria-pressed={playing}
      title="Listen from this moment"
      className={look}
    >
      {icon}
    </button>
  );
}
