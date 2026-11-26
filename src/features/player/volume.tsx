"use client";

import { Volume1, Volume2, VolumeX } from "lucide-react";
import { useEffect, useSyncExternalStore, type RefObject } from "react";
import { loadScript } from "@/features/player/seek";
import { cn } from "@/lib/utils";

/* One volume for every player on the site, remembered in this browser (0–100). */
const KEY = "tom-volume-v1";
const DEFAULT = 80;
const listeners = new Set<() => void>();
let cache: number | null = null;

function read(): number {
  if (cache === null) {
    try {
      const saved = Number(window.localStorage.getItem(KEY));
      cache =
        window.localStorage.getItem(KEY) !== null && saved >= 0 && saved <= 100 ? saved : DEFAULT;
    } catch {
      cache = DEFAULT;
    }
  }
  return cache;
}

export function setVolume(volume: number) {
  cache = Math.round(Math.min(100, Math.max(0, volume)));
  try {
    window.localStorage.setItem(KEY, String(cache));
  } catch {
    // Kept for this visit.
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useVolume(): number {
  return useSyncExternalStore(subscribe, read, () => DEFAULT);
}

type Platform = "youtube" | "soundcloud" | "mixcloud";

/** Sets an embed's volume through the platform's official player API. */
async function applyVolume(platform: Platform, iframe: HTMLIFrameElement, volume: number) {
  if (platform === "youtube") {
    // The YouTube embed (enablejsapi=1) takes commands over postMessage.
    const send = (message: object) =>
      iframe.contentWindow?.postMessage(
        JSON.stringify(message),
        "https://www.youtube-nocookie.com",
      );
    send({ event: "listening", id: 1 });
    send({ event: "command", func: volume === 0 ? "mute" : "unMute", args: [] });
    send({ event: "command", func: "setVolume", args: [volume] });
    return;
  }
  if (platform === "soundcloud") {
    await loadScript("https://w.soundcloud.com/player/api.js");
    window.SC?.Widget(iframe).setVolume(volume);
    return;
  }
  await loadScript("https://widget.mixcloud.com/media/js/widgetApi.js");
  const widget = window.Mixcloud?.PlayerWidget(iframe);
  if (!widget) return;
  await widget.ready;
  await widget.setVolume(volume / 100);
}

/** Keeps an embed at the site volume: on load, a moment after (players start late) and on change. */
export function useEmbedVolume(
  frameRef: RefObject<HTMLIFrameElement | null>,
  platform: Platform | undefined,
  reloadKey: string,
) {
  const volume = useVolume();
  useEffect(() => {
    const iframe = frameRef.current;
    if (!iframe || !platform) return;
    const apply = () => {
      applyVolume(platform, iframe, volume).catch(() => {
        // The player keeps its own volume; its built-in controls still work.
      });
    };
    apply();
    iframe.addEventListener("load", apply);
    const timers = [1000, 3000, 6000].map((ms) => window.setTimeout(apply, ms));
    return () => {
      iframe.removeEventListener("load", apply);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [frameRef, platform, reloadKey, volume]);
}

/** Louder / quieter slider with a mute button, shared by every player. */
export function VolumeControl({
  className,
  tone = "light",
}: {
  className?: string;
  tone?: "light" | "dark";
}) {
  const volume = useVolume();
  const Icon = volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2;
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <button
        type="button"
        onClick={() => setVolume(volume === 0 ? DEFAULT : 0)}
        aria-label={volume === 0 ? "Unmute" : "Mute"}
        className={cn(
          "inline-flex size-8 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none",
          tone === "dark"
            ? "hover:bg-white/15 focus-visible:ring-white"
            : "hover:bg-muted focus-visible:ring-ring",
        )}
      >
        <Icon aria-hidden="true" className="size-4" />
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={volume}
        onChange={(event) => setVolume(Number(event.target.value))}
        aria-label="Volume"
        aria-valuetext={`${volume}%`}
        className={cn(
          "h-1.5 w-full min-w-16 cursor-pointer",
          tone === "dark" ? "accent-white" : "accent-primary",
        )}
      />
    </div>
  );
}
