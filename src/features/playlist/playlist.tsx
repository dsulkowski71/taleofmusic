"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { usePlayer } from "@/features/player/player";
import type { PlayableSet, PlayableSource } from "@/features/player/types";

/** One track of the visitor's playlist: a moment of a set, played from its start time. */
export type PlaylistItem = {
  /** `${setSlug}@${seconds}` — the same moment is only added once. */
  id: string;
  /** "Artist – Title (Version)", or "ID" for unnamed tracks. */
  label: string;
  trackSlug: string | null;
  setSlug: string;
  setTitle: string;
  seconds: number;
  sources: PlayableSource[];
};

type PlaylistApi = {
  items: PlaylistItem[];
  /** Index of the item playing in the playlist bar, or null. */
  playing: number | null;
  /** Changes on every play request, so the embed reloads even for the same item. */
  n: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  has: (id: string) => boolean;
  add: (item: Omit<PlaylistItem, "id">) => void;
  remove: (id: string) => void;
  move: (id: string, by: -1 | 1) => void;
  clear: () => void;
  playAt: (index: number) => void;
  next: () => void;
  previous: () => void;
  stop: () => void;
};

const STORAGE_KEY = "tom-playlist-v1";
const MAX_ITEMS = 200;

/** Only the official embeds this site builds itself (the list lives in the visitor's browser). */
const EMBED_PREFIXES = [
  "https://www.youtube-nocookie.com/embed/",
  "https://w.soundcloud.com/player/",
  "https://www.mixcloud.com/widget/iframe/",
];

export const playlistId = (setSlug: string, seconds: number) => `${setSlug}@${seconds}`;

function isItem(value: unknown): value is PlaylistItem {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.label === "string" &&
    typeof v.setSlug === "string" &&
    /^[a-z0-9-]+$/.test(v.setSlug) &&
    typeof v.setTitle === "string" &&
    typeof v.seconds === "number" &&
    Number.isInteger(v.seconds) &&
    v.seconds >= 0 &&
    (v.trackSlug === null ||
      (typeof v.trackSlug === "string" && /^[a-z0-9-]+$/.test(v.trackSlug))) &&
    Array.isArray(v.sources) &&
    v.sources.length > 0 &&
    v.sources.every(
      (s: unknown) =>
        !!s &&
        typeof s === "object" &&
        typeof (s as PlayableSource).embedUrl === "string" &&
        EMBED_PREFIXES.some((p) => (s as PlayableSource).embedUrl.startsWith(p)),
    )
  );
}

function load(): PlaylistItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isItem).slice(0, MAX_ITEMS) : [];
  } catch {
    return [];
  }
}

function save(items: PlaylistItem[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Private mode or full storage: the playlist still works until the tab closes.
  }
}

/* The list lives in localStorage; this small store keeps every component in step with it. */
const EMPTY: PlaylistItem[] = [];
let cache: PlaylistItem[] | null = null;
const listeners = new Set<() => void>();

const store = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get(): PlaylistItem[] {
    if (cache === null) cache = load();
    return cache;
  },
  set(update: (items: PlaylistItem[]) => PlaylistItem[]) {
    cache = update(store.get());
    save(cache);
    for (const listener of listeners) listener();
  },
};

const PlaylistContext = createContext<PlaylistApi | null>(null);

/**
 * The visitor's own playlist: tracks picked from tracklists, kept in this browser (no account),
 * played one after another in the bar at the bottom while they keep browsing.
 */
export function PlaylistProvider({ children }: { children: React.ReactNode }) {
  const player = usePlayer();
  const items = useSyncExternalStore(store.subscribe, store.get, () => EMPTY);
  const setItems = store.set;
  const [playing, setPlaying] = useState<number | null>(null);
  const [n, setN] = useState(0);
  const [open, setOpen] = useState(false);

  // One thing plays at a time: Play anywhere on a page stops the playlist.
  const pageRequest = player.current ? `${player.current.slug}#${player.seek?.n ?? 0}` : null;
  const [seenRequest, setSeenRequest] = useState(pageRequest);
  if (pageRequest !== seenRequest) {
    setSeenRequest(pageRequest);
    if (pageRequest !== null && playing !== null) setPlaying(null);
  }

  const { stop: stopPage } = player;
  const playAt = useCallback(
    (index: number) => {
      stopPage();
      setPlaying(index);
      setN((x) => x + 1);
    },
    [stopPage],
  );

  const api = useMemo<PlaylistApi>(() => {
    const ids = new Set(items.map((i) => i.id));
    return {
      items,
      playing,
      n,
      open,
      setOpen,
      has: (id) => ids.has(id),
      add: (item) => {
        const id = playlistId(item.setSlug, item.seconds);
        setItems((list) =>
          list.some((i) => i.id === id) ? list : [...list, { ...item, id }].slice(0, MAX_ITEMS),
        );
      },
      remove: (id) => {
        const index = items.findIndex((i) => i.id === id);
        if (index < 0) return;
        setItems((list) => list.filter((i) => i.id !== id));
        if (playing !== null) {
          if (index === playing) setPlaying(null);
          else if (index < playing) setPlaying(playing - 1);
        }
      },
      move: (id, by) => {
        const index = items.findIndex((i) => i.id === id);
        const to = index + by;
        if (index < 0 || to < 0 || to >= items.length) return;
        setItems((list) => {
          const copy = [...list];
          const [moved] = copy.splice(index, 1);
          copy.splice(to, 0, moved!);
          return copy;
        });
        if (playing === index) setPlaying(to);
        else if (playing === to) setPlaying(index);
      },
      clear: () => {
        setItems(() => []);
        setPlaying(null);
      },
      playAt,
      next: () => {
        if (playing !== null && playing < items.length - 1) playAt(playing + 1);
      },
      previous: () => {
        if (playing !== null && playing > 0) playAt(playing - 1);
      },
      stop: () => setPlaying(null),
    };
  }, [items, setItems, playing, n, open, playAt]);

  return <PlaylistContext.Provider value={api}>{children}</PlaylistContext.Provider>;
}

export function usePlaylist(): PlaylistApi {
  const api = useContext(PlaylistContext);
  if (!api) throw new Error("usePlaylist must be used inside PlaylistProvider");
  return api;
}

/** Playlist item data for a moment of a set. */
export function playlistItemFor(
  set: PlayableSet,
  seconds: number,
  label: string,
  trackSlug: string | null,
): Omit<PlaylistItem, "id"> {
  return {
    label,
    trackSlug,
    setSlug: set.slug,
    setTitle: set.title,
    seconds,
    sources: set.sources,
  };
}
