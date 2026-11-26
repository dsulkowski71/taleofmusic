"use client";

import { Play } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { playlistItemFor, usePlaylist } from "@/features/playlist/playlist";
import { AddToPlaylistButton } from "@/features/playlist/add-to-playlist-button";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import type { PopularTrack } from "@/server/charts/popular";

const NAME = "Popular this week";

/**
 * "Popular this week": a ready-made playlist of the tracks people listen to most here. Play all
 * puts it into the visitor's playlists and plays it in the bar, one track after another.
 */
export function PopularPlaylist({
  tracks,
  byListens,
}: {
  tracks: PopularTrack[];
  byListens: boolean;
}) {
  const playlist = usePlaylist();
  if (tracks.length === 0) return null;
  const items = tracks.map((t) =>
    playlistItemFor(t.set, t.seconds, t.label, t.trackSlug, t.endSeconds),
  );
  const playFrom = (index: number) => {
    playlist.playList(NAME, [...items.slice(index), ...items.slice(0, index)]);
  };

  return (
    <section
      aria-labelledby="popular-heading"
      className="rounded-2xl bg-black p-5 text-white sm:p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="popular-heading" className="text-2xl font-bold sm:text-3xl">
            {NAME}
          </h2>
          <p className="mt-1 text-sm text-white/75">
            {byListens
              ? "The tracks people played most here in the last 7 days."
              : "The tracks DJs played most this month."}{" "}
            Each plays from its moment in the set, then the next one starts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => playFrom(0)}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 font-bold text-primary-foreground hover:bg-white hover:text-black focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
        >
          <Play aria-hidden="true" className="size-4 fill-current" />
          Play all
        </button>
      </div>
      <ol className="mt-5 grid grid-cols-1 gap-x-8 md:grid-cols-2">
        {tracks.map((track, index) => (
          <li
            key={`${track.trackSlug}-${index}`}
            className="flex items-center gap-3 border-t border-white/15 py-2.5"
          >
            <span className="tabular font-cue w-7 shrink-0 text-2xl">{index + 1}</span>
            <button
              type="button"
              onClick={() => playFrom(index)}
              aria-label={`Play ${track.label}`}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-black hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              <Play aria-hidden="true" className="ml-0.5 size-3.5 fill-current" />
            </button>
            <span className="min-w-0 flex-1 text-sm">
              <Link
                href={`/tracks/${track.trackSlug}` as Route}
                className="block truncate font-semibold hover:underline"
              >
                {track.label}
              </Link>
              <span className="block truncate text-xs text-white/70">
                {formatTimestamp(track.seconds)} in {track.setTitle}
                {track.plays > 0 ? ` · ${track.plays} ${track.plays === 1 ? "play" : "plays"}` : ""}
              </span>
            </span>
            <AddToPlaylistButton
              set={track.set}
              seconds={track.seconds}
              endSeconds={track.endSeconds}
              label={track.label}
              trackSlug={track.trackSlug}
              tone="dark"
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
