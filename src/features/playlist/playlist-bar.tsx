"use client";

import {
  ChevronDown,
  ChevronUp,
  ListMusic,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
  X,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { seekEmbed, watchProgress, youtubeFrom } from "@/features/player/seek";
import { useEmbedVolume, VolumeControl } from "@/features/player/volume";
import { usePlaylist, type PlaylistItem } from "@/features/playlist/playlist";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import { cn } from "@/lib/utils";

const frameClass = {
  youtube: "aspect-video w-full",
  soundcloud: "h-[166px] w-full",
  mixcloud: "h-[120px] w-full",
} as const;

function PlaylistFrame({
  item,
  n,
  onEnd,
}: {
  item: PlaylistItem;
  n: number;
  /** Called once when the track's time in the set is over. */
  onEnd: () => void;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  });
  const source = item.sources[0]!;
  const platform = source.platform;
  useEffect(() => {
    if (!frameRef.current || (platform !== "mixcloud" && platform !== "soundcloud")) return;
    seekEmbed(platform, frameRef.current, item.seconds).catch(() => {
      // Keeps playing from the start; the visitor can still seek in the embed.
    });
  }, [platform, item.seconds, n]);
  const src = platform === "youtube" ? youtubeFrom(source.embedUrl, item.seconds) : source.embedUrl;
  // When the next track of the set starts, the playlist moves on to its own next track.
  useEffect(() => {
    const iframe = frameRef.current;
    const end = item.endSeconds;
    if (!iframe || !end) return;
    let done = false;
    return watchProgress(platform, iframe, (seconds) => {
      if (!done && seconds >= end - 0.5 && seconds < end + 120) {
        done = true;
        onEndRef.current();
      }
    });
  }, [platform, item.endSeconds, item.id, n]);
  useEmbedVolume(frameRef, platform, `${item.id}-${n}`);
  return (
    <iframe
      ref={frameRef}
      key={`${item.id}-${n}`}
      src={src}
      title={`${item.label} in ${item.setTitle} on ${source.platformName}`}
      className={cn("block rounded-lg border-0 bg-black", frameClass[platform])}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
      sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
    />
  );
}

const iconButton =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-40 disabled:hover:bg-transparent focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none";

/**
 * "My playlist": a slim bar at the bottom of every page once the visitor has added a track,
 * with a panel that slides up to listen, reorder and remove. Keeps playing across pages.
 */
export function PlaylistBar() {
  const {
    items,
    lists,
    active,
    playing,
    n,
    open,
    setOpen,
    setActive,
    createList,
    renameList,
    deleteList,
    playAt,
    next,
    previous,
    stop,
    remove,
    move,
    clear,
  } = usePlaylist();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  const total = lists.reduce((sum, list) => sum + list.items.length, 0);
  if (total === 0 && lists.length === 1) return null;
  const current = playing !== null ? items[playing] : undefined;

  return (
    <>
      {/* Room at the end of the page so the bar never covers the footer. */}
      <div aria-hidden="true" className="h-16" />
      <div
        ref={panelRef}
        id="playlist-panel"
        role="region"
        aria-label="Playlists"
        className={cn(
          "fixed right-0 bottom-16 z-40 flex max-h-[calc(100vh-6rem)] w-full flex-col rounded-t-xl border border-border bg-card shadow-2xl transition-transform motion-reduce:transition-none sm:right-4 sm:w-[26rem]",
          // Hidden, not removed: the embed keeps playing while the panel is closed.
          open ? "translate-y-0" : "invisible translate-y-[calc(100%+4rem)]",
        )}
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <label htmlFor="playlist-pick" className="sr-only">
            Playlist
          </label>
          <select
            id="playlist-pick"
            value={active.id}
            onChange={(event) => setActive(event.target.value)}
            className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm font-bold"
          >
            {lists.map((list) => (
              <option key={list.id} value={list.id}>
                {list.name} ({list.items.length})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close the playlist"
            className="inline-flex size-8 items-center justify-center rounded-full hover:bg-muted"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
          <div className="flex w-full flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
            <button
              type="button"
              onClick={() => {
                const name = window.prompt("Name of the new playlist");
                if (name?.trim()) createList(name);
              }}
              className="hover:text-foreground hover:underline"
            >
              New playlist
            </button>
            <button
              type="button"
              onClick={() => {
                const name = window.prompt("Rename the playlist", active.name);
                if (name?.trim()) renameList(active.id, name);
              }}
              className="hover:text-foreground hover:underline"
            >
              Rename
            </button>
            <button
              type="button"
              onClick={() => {
                if (items.length > 0 && window.confirm("Remove every track from this playlist?"))
                  clear();
              }}
              className="hover:text-foreground hover:underline"
            >
              Clear
            </button>
            {lists.length > 1 ? (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete the playlist “${active.name}”?`))
                    deleteList(active.id);
                }}
                className="hover:text-foreground hover:underline"
              >
                Delete
              </button>
            ) : null}
          </div>
        </div>
        {current ? (
          <div className="border-b border-border bg-black p-3">
            <PlaylistFrame item={current} n={n} onEnd={next} />
            <VolumeControl tone="dark" className="mt-2 text-white" />
          </div>
        ) : null}
        <ol className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">
          {items.map((item, index) => {
            const active = index === playing;
            return (
              <li
                key={item.id}
                className={cn("flex items-center gap-2 px-3 py-2", active && "bg-accent")}
              >
                <button
                  type="button"
                  onClick={() => (active ? stop() : playAt(index))}
                  aria-label={active ? `Stop ${item.label}` : `Play ${item.label}`}
                  className={cn(
                    "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-white",
                    active ? "bg-primary" : "bg-black hover:bg-primary",
                  )}
                >
                  {active ? (
                    <Pause aria-hidden="true" className="size-3.5 fill-current" />
                  ) : (
                    <Play aria-hidden="true" className="ml-0.5 size-3.5 fill-current" />
                  )}
                </button>
                <span className="min-w-0 flex-1 text-sm">
                  {item.trackSlug ? (
                    <Link
                      href={`/tracks/${item.trackSlug}` as Route}
                      className="block truncate font-semibold hover:text-primary hover:underline"
                    >
                      {item.label}
                    </Link>
                  ) : (
                    <span className="block truncate font-semibold">{item.label}</span>
                  )}
                  <Link
                    href={`/sets/${item.setSlug}?play=1&t=${item.seconds}` as Route}
                    className="block truncate text-xs text-muted-foreground hover:text-primary hover:underline"
                  >
                    <span className="tabular">{formatTimestamp(item.seconds)}</span> in{" "}
                    {item.setTitle}
                  </Link>
                </span>
                <span className="flex shrink-0 items-center">
                  <button
                    type="button"
                    onClick={() => move(item.id, -1)}
                    disabled={index === 0}
                    aria-label={`Move ${item.label} up`}
                    className="inline-flex size-7 items-center justify-center rounded-full hover:bg-muted disabled:opacity-30"
                  >
                    <ChevronUp aria-hidden="true" className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(item.id, 1)}
                    disabled={index === items.length - 1}
                    aria-label={`Move ${item.label} down`}
                    className="inline-flex size-7 items-center justify-center rounded-full hover:bg-muted disabled:opacity-30"
                  >
                    <ChevronDown aria-hidden="true" className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(item.id)}
                    aria-label={`Remove ${item.label} from the playlist`}
                    className="inline-flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
        <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
          Saved in this browser. Each track plays from its moment in the DJ set and the next one
          starts when it ends.
        </p>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 h-16 bg-black text-white">
        <div className="mx-auto flex h-full max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls="playlist-panel"
            aria-label={`${active.name} ${items.length} ${items.length === 1 ? "track" : "tracks"}`}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-white/10 px-3 text-sm font-semibold hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            <ListMusic aria-hidden="true" className="size-4" />
            <span className="hidden max-w-40 truncate sm:inline">{active.name}</span>
            <span className="tabular">{items.length}</span>
          </button>
          <p className="min-w-0 flex-1 text-sm">
            {current ? (
              <>
                <span className="block truncate font-semibold">{current.label}</span>
                <span className="block truncate text-xs text-white/75">
                  {formatTimestamp(current.seconds)} in {current.setTitle}
                </span>
              </>
            ) : (
              <span className="block truncate text-white/75">
                Press Play to listen to your tracks one by one.
              </span>
            )}
          </p>
          <button
            type="button"
            onClick={previous}
            disabled={playing === null || playing === 0}
            aria-label="Previous track"
            className={iconButton}
          >
            <SkipBack aria-hidden="true" className="size-4 fill-current" />
          </button>
          <button
            type="button"
            onClick={() => (playing === null ? playAt(0) : stop())}
            aria-label={playing === null ? "Play the playlist" : "Stop the playlist"}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-white hover:text-black focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            {playing === null ? (
              <Play aria-hidden="true" className="ml-0.5 size-4 fill-current" />
            ) : (
              <Pause aria-hidden="true" className="size-4 fill-current" />
            )}
          </button>
          <button
            type="button"
            onClick={next}
            disabled={playing === null || playing >= items.length - 1}
            aria-label="Next track"
            className={iconButton}
          >
            <SkipForward aria-hidden="true" className="size-4 fill-current" />
          </button>
          <VolumeControl tone="dark" className="hidden w-36 md:flex" />
        </div>
      </div>
    </>
  );
}
