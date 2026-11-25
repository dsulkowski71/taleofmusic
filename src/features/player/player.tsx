"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { PlayableSet } from "@/features/player/types";

type PlayerState = {
  /** Sets the visitor can step through with Prev and Next (the list Play was pressed in). */
  queue: PlayableSet[];
  index: number;
  /** Which of the current set's sources is loaded. */
  sourceIndex: number;
};

type PlayerApi = {
  current: PlayableSet | null;
  sourceIndex: number;
  hasPrevious: boolean;
  hasNext: boolean;
  /** Plays `set`; `queue` (which should contain it) becomes the Prev/Next list. */
  play: (set: PlayableSet, queue?: PlayableSet[]) => void;
  previous: () => void;
  next: () => void;
  chooseSource: (index: number) => void;
  stop: () => void;
};

const PlayerContext = createContext<PlayerApi | null>(null);

/**
 * One player for the whole site. It lives in the root layout, so the embed keeps playing
 * while the visitor moves between pages. Nothing loads until the visitor presses Play.
 */
export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PlayerState | null>(null);

  const play = useCallback((set: PlayableSet, queue?: PlayableSet[]) => {
    const list = queue && queue.some((s) => s.slug === set.slug) ? queue : [set];
    setState({ queue: list, index: list.findIndex((s) => s.slug === set.slug), sourceIndex: 0 });
  }, []);

  const step = useCallback((by: number) => {
    setState((s) => {
      if (!s) return s;
      const index = s.index + by;
      if (index < 0 || index >= s.queue.length) return s;
      return { ...s, index, sourceIndex: 0 };
    });
  }, []);

  const api = useMemo<PlayerApi>(
    () => ({
      current: state ? (state.queue[state.index] ?? null) : null,
      sourceIndex: state?.sourceIndex ?? 0,
      hasPrevious: Boolean(state && state.index > 0),
      hasNext: Boolean(state && state.index < state.queue.length - 1),
      play,
      previous: () => step(-1),
      next: () => step(1),
      chooseSource: (sourceIndex) => setState((s) => (s ? { ...s, sourceIndex } : s)),
      stop: () => setState(null),
    }),
    [state, play, step],
  );

  return <PlayerContext.Provider value={api}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerApi {
  const api = useContext(PlayerContext);
  if (!api) throw new Error("usePlayer must be used inside PlayerProvider");
  return api;
}
