"use client";

import { Check, ListPlus } from "lucide-react";
import type { PlayableSet } from "@/features/player/types";
import { playlistId, playlistItemFor, usePlaylist } from "@/features/playlist/playlist";
import { cn } from "@/lib/utils";

/** Adds a moment of a set (one track) to the visitor's playlist; pressed again, removes it. */
export function AddToPlaylistButton({
  set,
  seconds,
  label,
  trackSlug,
  className,
}: {
  set: PlayableSet;
  seconds: number;
  label: string;
  trackSlug: string | null;
  className?: string;
}) {
  const playlist = usePlaylist();
  const id = playlistId(set.slug, seconds);
  const added = playlist.has(id);
  return (
    <button
      type="button"
      onClick={() =>
        added ? playlist.remove(id) : playlist.add(playlistItemFor(set, seconds, label, trackSlug))
      }
      aria-pressed={added}
      aria-label={added ? `Remove ${label} from my playlist` : `Add ${label} to my playlist`}
      title={added ? "In your playlist — press to remove" : "Add to my playlist"}
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full border focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
        added
          ? "border-primary bg-primary text-primary-foreground"
          : "border-input text-foreground hover:border-primary hover:text-primary",
        className,
      )}
    >
      {added ? (
        <Check aria-hidden="true" className="size-4" />
      ) : (
        <ListPlus aria-hidden="true" className="size-4" />
      )}
    </button>
  );
}
