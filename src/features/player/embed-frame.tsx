"use client";

import { useEffect, useRef } from "react";
import { usePlayer } from "@/features/player/player";
import { seekEmbed, youtubeFrom } from "@/features/player/seek";
import { useEmbedVolume, VolumeControl } from "@/features/player/volume";
import type { PlayableSet } from "@/features/player/types";
import { cn } from "@/lib/utils";

const frameClass = {
  youtube: "aspect-video w-full",
  soundcloud: "h-[166px] w-full",
  mixcloud: "h-[120px] w-full",
} as const;

/**
 * The platform's embed for the set that is playing, moved to the requested moment
 * (YouTube through the start time, Mixcloud and SoundCloud through their widget API).
 */
export function EmbedFrame({ set, className }: { set: PlayableSet; className?: string }) {
  const { sourceIndex, seek } = usePlayer();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const source = set.sources[sourceIndex] ?? set.sources[0];
  const platform = source?.platform;

  useEffect(() => {
    if (!seek || !frameRef.current || (platform !== "mixcloud" && platform !== "soundcloud")) {
      return;
    }
    seekEmbed(platform, frameRef.current, seek.seconds).catch(() => {
      // The embed keeps playing from where it is; the visitor can still seek in it.
    });
  }, [seek, platform, source?.embedUrl]);

  const video = platform === "youtube";
  const src = !source
    ? ""
    : video && seek
      ? youtubeFrom(source.embedUrl, seek.seconds)
      : source.embedUrl;
  useEmbedVolume(frameRef, platform, src);

  if (!source) return null;
  return (
    <>
      <iframe
        ref={frameRef}
        key={video ? src : source.embedUrl}
        src={src}
        title={`${set.title} on ${source.platformName}`}
        className={cn("block rounded-lg border-0 bg-card", frameClass[source.platform], className)}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
      />
      <VolumeControl className="mt-2 max-w-56" />
    </>
  );
}
