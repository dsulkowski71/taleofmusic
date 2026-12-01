"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { countPlay } from "@/features/player/count-play";
import { usePlayer } from "@/features/player/player";
import type { PlayableSet, PlayableSource } from "@/features/player/types";

/** One track of a playlist: a moment of a set, played from its start until the next track. */
export type PlaylistItem = {
  /** `${setSlug}@${seconds}` — the same moment is only added once per playlist. */
  id: string;
  /** "Artist – Title (Version)", or "ID" for unnamed tracks. */
  label: string;
  trackSlug: string | null;
  setSlug: string;
  setTitle: string;
  seconds: number;
  /** Where the next track of the set starts: the playlist moves on there. */
  endSeconds?: number | null;
  sources: PlayableSource[];
};

export type Playlist = { id: string; name: string; items: PlaylistItem[] };

type State = { lists: Playlist[]; active: string };

type PlaylistApi = {
  lists: Playlist[];
  active: Playlist;
  items: PlaylistItem[];
  /** Index of the item playing (in the active playlist), or null. */
  playing: number | null;
  /** Changes on every play request, so the embed reloads even for the same item. */
  n: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  setActive: (listId: string) => void;
  createList: (name: string) => string;
  renameList: (listId: string, name: string) => void;
  deleteList: (listId: string) => void;
  /** Puts these tracks into the playlist with this name (made if needed) and plays the first. */
  playList: (name: string, items: Omit<PlaylistItem, "id">[]) => void;
  has: (id: string, listId?: string) => boolean;
  add: (item: Omit<PlaylistItem, "id">, listId?: string) => void;
  remove: (id: string, listId?: string) => void;
  move: (id: string, by: -1 | 1) => void;
  clear: () => void;
  /** Stores where an item's part of the set ends (looked up for older playlists). */
  setEnd: (id: string, end: number) => void;
  playAt: (index: number) => void;
  next: () => void;
  previous: () => void;
  stop: () => void;
};

const STORAGE_KEY = "tom-playlists-v2";
const OLD_KEY = "tom-playlist-v1";
const MAX_ITEMS = 200;
const MAX_LISTS = 30;
const DEFAULT_NAME = "My playlist";

/** Only the official embeds this site builds itself (the lists live in the visitor's browser). */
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
    (v.endSeconds === undefined ||
      v.endSeconds === null ||
      (typeof v.endSeconds === "number" && v.endSeconds > v.seconds)) &&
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

const newId = () => Math.random().toString(36).slice(2, 10);
const cleanName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, 60);

function fresh(): State {
  const id = newId();
  return { lists: [{ id, name: DEFAULT_NAME, items: [] }], active: id };
}

function load(): State {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { lists?: unknown; active?: unknown };
      const lists = (Array.isArray(parsed.lists) ? parsed.lists : [])
        .filter(
          (l): l is Playlist =>
            !!l &&
            typeof (l as Playlist).id === "string" &&
            typeof (l as Playlist).name === "string" &&
            Array.isArray((l as Playlist).items),
        )
        .slice(0, MAX_LISTS)
        .map((l) => ({
          id: l.id,
          name: cleanName(l.name) || DEFAULT_NAME,
          items: l.items.filter(isItem).slice(0, MAX_ITEMS),
        }));
      if (lists.length > 0) {
        const active = lists.some((l) => l.id === parsed.active)
          ? String(parsed.active)
          : lists[0]!.id;
        return { lists, active };
      }
    }
    // The first version kept one list.
    const old = window.localStorage.getItem(OLD_KEY);
    const items: unknown = old ? JSON.parse(old) : [];
    const state = fresh();
    if (Array.isArray(items)) state.lists[0]!.items = items.filter(isItem).slice(0, MAX_ITEMS);
    return state;
  } catch {
    return fresh();
  }
}

function save(state: State) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode or full storage: the playlists still work until the tab closes.
  }
}

/* The lists live in localStorage; this small store keeps every component in step with them. */
const SERVER_STATE: State = {
  lists: [{ id: "server", name: DEFAULT_NAME, items: [] }],
  active: "server",
};
let cache: State | null = null;
const listeners = new Set<() => void>();

const store = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get(): State {
    if (cache === null) cache = load();
    return cache;
  },
  set(update: (state: State) => State) {
    cache = update(store.get());
    save(cache);
    for (const listener of listeners) listener();
  },
};

const PlaylistContext = createContext<PlaylistApi | null>(null);

/**
 * The visitor's playlists: tracks picked from tracklists, kept in this browser (no account),
 * played one after another in the bar at the bottom while they keep browsing.
 */
export function PlaylistProvider({ children }: { children: React.ReactNode }) {
  const player = usePlayer();
  const state = useSyncExternalStore(store.subscribe, store.get, () => SERVER_STATE);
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
      const item = store.get().lists.find((l) => l.id === store.get().active)?.items[index];
      if (item) countPlay(item.setSlug, item.seconds);
      stopPage();
      setPlaying(index);
      setN((x) => x + 1);
    },
    [stopPage],
  );

  const api = useMemo<PlaylistApi>(() => {
    const active = state.lists.find((l) => l.id === state.active) ?? state.lists[0]!;
    const items = active.items;
    const updateList = (listId: string, change: (items: PlaylistItem[]) => PlaylistItem[]) =>
      store.set((s) => ({
        ...s,
        lists: s.lists.map((l) => (l.id === listId ? { ...l, items: change(l.items) } : l)),
      }));
    const listOf = (listId?: string) =>
      state.lists.find((l) => l.id === (listId ?? active.id)) ?? active;
    return {
      lists: state.lists,
      active,
      items,
      playing,
      n,
      open,
      setOpen,
      setActive: (listId) => {
        if (listId === active.id) return;
        setPlaying(null);
        store.set((s) => ({ ...s, active: listId }));
      },
      createList: (name) => {
        const id = newId();
        store.set((s) => ({
          lists: [...s.lists, { id, name: cleanName(name) || DEFAULT_NAME, items: [] }].slice(
            0,
            MAX_LISTS,
          ),
          active: id,
        }));
        setPlaying(null);
        return id;
      },
      renameList: (listId, name) => {
        const clean = cleanName(name);
        if (!clean) return;
        store.set((s) => ({
          ...s,
          lists: s.lists.map((l) => (l.id === listId ? { ...l, name: clean } : l)),
        }));
      },
      deleteList: (listId) => {
        if (listId === active.id) setPlaying(null);
        store.set((s) => {
          const lists = s.lists.filter((l) => l.id !== listId);
          if (lists.length === 0) return fresh();
          return { lists, active: lists.some((l) => l.id === s.active) ? s.active : lists[0]!.id };
        });
      },
      playList: (name, list) => {
        const clean = cleanName(name) || DEFAULT_NAME;
        const items = list
          .map((item) => ({ ...item, id: playlistId(item.setSlug, item.seconds) }))
          .slice(0, MAX_ITEMS);
        store.set((s) => {
          const existing = s.lists.find((l) => l.name === clean);
          if (existing) {
            return {
              lists: s.lists.map((l) => (l.id === existing.id ? { ...l, items } : l)),
              active: existing.id,
            };
          }
          const id = newId();
          return { lists: [...s.lists, { id, name: clean, items }].slice(-MAX_LISTS), active: id };
        });
        playAt(0);
        setOpen(true);
      },
      has: (id, listId) => listOf(listId).items.some((i) => i.id === id),
      add: (item, listId) => {
        const id = playlistId(item.setSlug, item.seconds);
        updateList(listOf(listId).id, (list) =>
          list.some((i) => i.id === id) ? list : [...list, { ...item, id }].slice(0, MAX_ITEMS),
        );
      },
      remove: (id, listId) => {
        const list = listOf(listId);
        const index = list.items.findIndex((i) => i.id === id);
        if (index < 0) return;
        updateList(list.id, (all) => all.filter((i) => i.id !== id));
        if (list.id === active.id && playing !== null) {
          if (index === playing) setPlaying(null);
          else if (index < playing) setPlaying(playing - 1);
        }
      },
      move: (id, by) => {
        const index = items.findIndex((i) => i.id === id);
        const to = index + by;
        if (index < 0 || to < 0 || to >= items.length) return;
        updateList(active.id, (list) => {
          const copy = [...list];
          const [moved] = copy.splice(index, 1);
          copy.splice(to, 0, moved!);
          return copy;
        });
        if (playing === index) setPlaying(to);
        else if (playing === to) setPlaying(index);
      },
      clear: () => {
        updateList(active.id, () => []);
        setPlaying(null);
      },
      setEnd: (id, end) =>
        store.set((s) => ({
          ...s,
          lists: s.lists.map((l) => ({
            ...l,
            items: l.items.map((i) =>
              i.id === id && end > i.seconds ? { ...i, endSeconds: end } : i,
            ),
          })),
        })),
      playAt,
      next: () => {
        if (playing !== null && playing < items.length - 1) playAt(playing + 1);
        else setPlaying(null);
      },
      previous: () => {
        if (playing !== null && playing > 0) playAt(playing - 1);
      },
      stop: () => setPlaying(null),
    };
  }, [state, playing, n, open, playAt]);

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
  endSeconds: number | null = null,
): Omit<PlaylistItem, "id"> {
  return {
    label,
    trackSlug,
    setSlug: set.slug,
    setTitle: set.title,
    seconds,
    endSeconds: endSeconds !== null && endSeconds > seconds ? endSeconds : null,
    sources: set.sources,
  };
}
