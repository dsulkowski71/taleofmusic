"use client";

import { useEffect } from "react";

type WakeLockSentinel = { release: () => Promise<void> };
type WakeLockNavigator = Navigator & {
  wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinel> };
};

/**
 * Keeps the phone screen on while the playlist plays (e.g. in a car): web players stop when
 * the screen locks. Taken again when the visitor comes back to the tab.
 */
export function useKeepAwake(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const nav = navigator as WakeLockNavigator;
    if (!nav.wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const take = () => {
      if (document.visibilityState !== "visible") return;
      nav.wakeLock
        ?.request("screen")
        .then((sentinel) => {
          if (stopped) void sentinel.release();
          else lock = sentinel;
        })
        .catch(() => {
          // Battery saver or no permission: the screen may lock as usual.
        });
    };
    take();
    document.addEventListener("visibilitychange", take);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", take);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}

/**
 * Track name on the lock screen / car display and the next and previous buttons there
 * (where the browser hands them to the page).
 */
export function useMediaSession(
  track: { title: string; artist: string; artwork: string | null } | null,
  controls: { next: () => void; previous: () => void },
) {
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    if (!track) {
      session.metadata = null;
      return;
    }
    try {
      session.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: "TALEOFMUSIC",
        artwork: track.artwork
          ? [{ src: track.artwork, sizes: "480x360", type: "image/jpeg" }]
          : [],
      });
      session.setActionHandler("nexttrack", () => controls.next());
      session.setActionHandler("previoustrack", () => controls.previous());
    } catch {
      // Older browsers: the page controls still work.
    }
    return () => {
      try {
        session.setActionHandler("nexttrack", null);
        session.setActionHandler("previoustrack", null);
      } catch {
        // Nothing to undo.
      }
    };
  }, [track, controls]);
}
