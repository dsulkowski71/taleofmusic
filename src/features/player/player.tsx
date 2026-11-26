"use client";

import { countPlay } from "@/features/player/count-play";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { PlayableSet } from "@/features/player/types";

type PlayerState = {
  /** Sets the visitor can step through with Prev and Next (the list Play was pressed in). */
  queue: PlayableSet[];
  index: number;
  /** Which of the current set's sources is loaded. */
  sourceIndex: number;
  /** Last "listen from here" request; `n` changes on every request, even for the same time. */
  seek: { seconds: number; n: number } | null;
};

type PlayerApi = {
  current: PlayableSet | null;
  sourceIndex: number;
  seek: { seconds: number; n: number } | null;
  hasPrevious: boolean;
  hasNext: boolean;
  /** Plays `set`; `queue` (which should contain it) becomes the Prev/Next list. */
  play: (set: PlayableSet, queue?: PlayableSet[]) => void;
  /** Plays `set` from a moment of the recording (keeps the player if it is already playing). */
  playFrom: (set: PlayableSet, seconds: number) => void;
  previous: () => void;
  next: () => void;
  chooseSource: (index: number) => void;
  stop: () => void;
};

const PlayerContext = createContext<PlayerApi | null>(null);

/**
 * What is playing on the set page: shared by its player, the tracklist times and the
 * Know this ID? panel. Nothing loads until the visitor presses Play.
 */
export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PlayerState | null>(null);

  const play = useCallback((set: PlayableSet, queue?: PlayableSet[]) => {
    const list = queue && queue.some((s) => s.slug === set.slug) ? queue : [set];
    setState({
      queue: list,
      index: list.findIndex((s) => s.slug === set.slug),
      sourceIndex: 0,
      seek: null,
    });
  }, []);

  const playFrom = useCallback((set: PlayableSet, seconds: number) => {
    countPlay(set.slug, seconds);
    setState((s) => {
      const n = (s?.seek?.n ?? 0) + 1;
      if (s && s.queue[s.index]?.slug === set.slug) return { ...s, seek: { seconds, n } };
      return { queue: [set], index: 0, sourceIndex: 0, seek: { seconds, n } };
    });
  }, []);

  const stop = useCallback(() => setState(null), []);

  const step = useCallback((by: number) => {
    setState((s) => {
      if (!s) return s;
      const index = s.index + by;
      if (index < 0 || index >= s.queue.length) return s;
      return { ...s, index, sourceIndex: 0, seek: null };
    });
  }, []);

  const api = useMemo<PlayerApi>(
    () => ({
      current: state ? (state.queue[state.index] ?? null) : null,
      sourceIndex: state?.sourceIndex ?? 0,
      seek: state?.seek ?? null,
      hasPrevious: Boolean(state && state.index > 0),
      hasNext: Boolean(state && state.index < state.queue.length - 1),
      play,
      playFrom,
      previous: () => step(-1),
      next: () => step(1),
      chooseSource: (sourceIndex) => setState((s) => (s ? { ...s, sourceIndex, seek: s.seek } : s)),
      stop,
    }),
    [state, play, playFrom, step, stop],
  );

  return <PlayerContext.Provider value={api}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerApi {
  const api = useContext(PlayerContext);
  if (!api) throw new Error("usePlayer must be used inside PlayerProvider");
  return api;
}
