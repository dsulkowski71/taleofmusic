"use client";

import { useEffect, useRef } from "react";
import { loadScript } from "@/features/player/seek";
import { useVolume } from "@/features/player/volume";

/**
 * One YouTube player for the whole playlist, driven by YouTube's official IFrame Player API.
 * The player is made once and every next track is loaded into it (loadVideoById with a start
 * and an end), so phones keep playing on their own: a brand-new embed per track needs a new
 * tap on most phones, the same player does not.
 */

type YTPlayer = {
  loadVideoById: (options: { videoId: string; startSeconds: number; endSeconds?: number }) => void;
  playVideo: () => void;
  getCurrentTime: () => number;
  getVideoData?: () => { video_id?: string };
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  destroy: () => void;
};
type YTNamespace = {
  Player: new (
    element: HTMLElement,
    options: {
      host?: string;
      videoId: string;
      width?: string;
      height?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: () => void;
      };
    },
  ) => YTPlayer;
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const ENDED = 0;

let apiReady: Promise<YTNamespace> | null = null;
function youtubeApi(): Promise<YTNamespace> {
  apiReady ??= new Promise<YTNamespace>((resolve, reject) => {
    if (window.YT?.Player) {
      resolve(window.YT);
      return;
    }
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT) resolve(window.YT);
    };
    loadScript("https://www.youtube.com/iframe_api").catch((error: unknown) => {
      apiReady = null;
      reject(error instanceof Error ? error : new Error("YouTube player unavailable"));
    });
  });
  return apiReady;
}

/** Video id from the site's own embed URL (https://www.youtube-nocookie.com/embed/ID…). */
export function youtubeIdOf(embedUrl: string): string | null {
  const match = /\/embed\/([\w-]{11})/.exec(embedUrl);
  return match ? match[1]! : null;
}

export function YouTubeDeck({
  videoId,
  start,
  end,
  playKey,
  title,
  onEnd,
}: {
  videoId: string;
  start: number;
  /** Where this track's part of the set is over; the next track starts there. */
  end: number | null;
  /** Changes on every play request (same track pressed again restarts it). */
  playKey: string;
  title: string;
  onEnd: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const readyRef = useRef(false);
  const onEndRef = useRef(onEnd);
  const doneRef = useRef(false);
  // Set once the player is really inside this track's part (a just-replaced video can still
  // report the old time or "ended" for a moment; that must not skip the new track).
  const armedRef = useRef(false);
  const wantedRef = useRef({ videoId, start, end });
  const volume = useVolume();
  const volumeRef = useRef(volume);

  useEffect(() => {
    onEndRef.current = onEnd;
    volumeRef.current = volume;
  });

  // The player itself: made once, kept while the bar lives.
  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!host) return;
    const mount = document.createElement("div");
    host.append(mount);
    youtubeApi()
      .then((YT) => {
        if (cancelled) return;
        const first = wantedRef.current;
        playerRef.current = new YT.Player(mount, {
          host: "https://www.youtube-nocookie.com",
          videoId: first.videoId,
          width: "100%",
          height: "100%",
          playerVars: {
            autoplay: 1,
            playsinline: 1,
            rel: 0,
            start: Math.floor(first.start),
            ...(first.end ? { end: Math.ceil(first.end) } : {}),
          },
          events: {
            onReady: () => {
              readyRef.current = true;
              const player = playerRef.current;
              if (!player) return;
              applyVolume(player, volumeRef.current);
              player.playVideo();
            },
            onStateChange: (event) => {
              if (event.data === ENDED && armedRef.current && !doneRef.current) {
                doneRef.current = true;
                onEndRef.current();
              }
            },
            // A video that can't play (removed, blocked here): go on with the next track.
            onError: () => {
              if (!doneRef.current) {
                doneRef.current = true;
                window.setTimeout(() => onEndRef.current(), 1500);
              }
            },
          },
        });
      })
      .catch(() => {
        // The bar shows the track; the visitor can open the set page instead.
      });
    return () => {
      cancelled = true;
      readyRef.current = false;
      playerRef.current?.destroy();
      playerRef.current = null;
      mount.remove();
    };
  }, []);

  // Every next track goes into the same player.
  useEffect(() => {
    wantedRef.current = { videoId, start, end };
    doneRef.current = false;
    armedRef.current = false;
    const player = playerRef.current;
    if (!player || !readyRef.current) return;
    player.loadVideoById({
      videoId,
      startSeconds: Math.floor(start),
      ...(end ? { endSeconds: Math.ceil(end) } : {}),
    });
  }, [videoId, start, end, playKey]);

  // Arms the track once it plays inside its part; safety net for phones that skip "ended".
  useEffect(() => {
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player || !readyRef.current || doneRef.current) return;
      const at = player.getCurrentTime();
      const current = player.getVideoData?.().video_id;
      if (current && current !== videoId) return;
      if (!armedRef.current) {
        if (at >= start - 2 && (!end || at < end - 1)) armedRef.current = true;
        return;
      }
      if (end && at >= end - 0.5 && at < end + 120) {
        doneRef.current = true;
        onEndRef.current();
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [videoId, start, end, playKey]);

  useEffect(() => {
    if (playerRef.current && readyRef.current) applyVolume(playerRef.current, volume);
  }, [volume]);

  return (
    <div
      ref={hostRef}
      title={title}
      className="aspect-video w-full overflow-hidden rounded-lg bg-black [&_iframe]:h-full [&_iframe]:w-full"
    />
  );
}

function applyVolume(player: YTPlayer, volume: number) {
  try {
    if (volume === 0) player.mute();
    else {
      player.unMute();
      player.setVolume(volume);
    }
  } catch {
    // The player keeps its own volume.
  }
}
