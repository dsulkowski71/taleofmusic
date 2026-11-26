"use client";

import { Check, ChevronDown, ListPlus, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { PlayableSet } from "@/features/player/types";
import { playlistId, playlistItemFor, usePlaylist } from "@/features/playlist/playlist";
import { cn } from "@/lib/utils";

/**
 * "Add to playlist": adds a track (a moment of a set) to the current playlist. The arrow opens
 * the visitor's playlists to add it to another one, or to start a new playlist.
 */
export function AddToPlaylistButton({
  set,
  seconds,
  endSeconds = null,
  label,
  trackSlug,
  className,
  tone = "light",
}: {
  set: PlayableSet;
  seconds: number;
  /** Where the next track of the set starts (the playlist moves on there). */
  endSeconds?: number | null;
  label: string;
  trackSlug: string | null;
  className?: string;
  /** "dark" on black panels. */
  tone?: "light" | "dark";
}) {
  const playlist = usePlaylist();
  const id = playlistId(set.slug, seconds);
  const added = playlist.has(id);
  const [menu, setMenu] = useState(false);
  const [name, setName] = useState("");
  const menuId = useId();
  const box = useRef<HTMLDivElement>(null);
  const item = () => playlistItemFor(set, seconds, label, trackSlug, endSeconds);

  useEffect(() => {
    if (!menu) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === "Escape"
          : !box.current?.contains(event.target as Node)
      ) {
        setMenu(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);

  return (
    <div ref={box} className={cn("relative inline-flex shrink-0", className)}>
      <button
        type="button"
        onClick={() => (added ? playlist.remove(id) : playlist.add(item()))}
        aria-pressed={added}
        aria-label={added ? `In playlist: remove ${label}` : `Add to playlist: ${label}`}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-l-full border py-0 pr-2 pl-3 text-xs font-bold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          added
            ? "border-primary bg-primary text-primary-foreground"
            : tone === "dark"
              ? "border-white bg-transparent text-white hover:bg-white hover:text-black"
              : "border-foreground bg-background text-foreground hover:bg-foreground hover:text-background",
        )}
      >
        {added ? (
          <Check aria-hidden="true" className="size-3.5" />
        ) : (
          <ListPlus aria-hidden="true" className="size-3.5" />
        )}
        <span className="hidden sm:inline">{added ? "In playlist" : "Add to playlist"}</span>
      </button>
      <button
        type="button"
        onClick={() => setMenu(!menu)}
        aria-expanded={menu}
        aria-controls={menuId}
        aria-label={`Choose a playlist for ${label}`}
        className={cn(
          "inline-flex h-8 w-7 items-center justify-center rounded-r-full border border-l-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          added
            ? "border-primary bg-primary text-primary-foreground"
            : tone === "dark"
              ? "border-white bg-transparent text-white hover:bg-white hover:text-black"
              : "border-foreground bg-background hover:bg-foreground hover:text-background",
        )}
      >
        <ChevronDown aria-hidden="true" className="size-3.5" />
      </button>
      {menu ? (
        <div
          id={menuId}
          className="absolute top-full right-0 z-30 mt-1 w-64 rounded-xl border border-border bg-card p-2 text-sm shadow-xl"
        >
          <p className="px-2 pt-1 pb-2 text-xs font-semibold text-muted-foreground">
            Add to a playlist
          </p>
          <ul>
            {playlist.lists.map((list) => {
              const inList = playlist.has(id, list.id);
              return (
                <li key={list.id}>
                  <button
                    type="button"
                    onClick={() =>
                      inList ? playlist.remove(id, list.id) : playlist.add(item(), list.id)
                    }
                    aria-pressed={inList}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted"
                  >
                    <span
                      className={cn(
                        "inline-flex size-4 shrink-0 items-center justify-center rounded border",
                        inList
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input",
                      )}
                    >
                      {inList ? <Check aria-hidden="true" className="size-3" /> : null}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{list.name}</span>
                    <span className="tabular text-xs text-muted-foreground">
                      {list.items.length}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <form
            className="mt-2 flex gap-1 border-t border-border pt-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!name.trim()) return;
              const listId = playlist.createList(name);
              playlist.add(item(), listId);
              setName("");
              setMenu(false);
            }}
          >
            <label htmlFor={`${menuId}-name`} className="sr-only">
              New playlist name
            </label>
            <input
              id={`${menuId}-name`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="New playlist"
              maxLength={60}
              className="h-8 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm"
            />
            <button
              type="submit"
              aria-label="Create the playlist and add the track"
              className="inline-flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground"
            >
              <Plus aria-hidden="true" className="size-4" />
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
