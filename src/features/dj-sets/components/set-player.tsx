"use client";

import { Play } from "lucide-react";
import Image from "next/image";
import { sizedThumbnail } from "@/features/dj-sets/thumbnails";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { usePlayer } from "@/features/player/player";
import { seekEmbed, youtubeFrom } from "@/features/player/seek";
import type { PlayableSet } from "@/features/player/types";
import { cn } from "@/lib/utils";

const frameClass = {
  youtube: "aspect-video w-full",
  soundcloud: "h-[166px] w-full",
  mixcloud: "h-[120px] w-full",
} as const;

/**
 * The set page's player, at the top of the page. No third-party iframe (and none of its
 * cookies) loads until the visitor presses Play — here, on a time in the tracklist, or on
 * "Listen" in Know this ID?, which play from that moment.
 */
export function SetPlayer({
  set,
  autoStart = false,
  startAt = null,
}: {
  set: PlayableSet | null;
  /** Opened from a Play button in a list: start right away. */
  autoStart?: boolean;
  /** …and from this second of the recording. */
  startAt?: number | null;
}) {
  const { current, sourceIndex, seek, play, playFrom, chooseSource, stop } = usePlayer();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const playing = Boolean(set && current?.slug === set.slug);
  const source = playing && set ? (set.sources[sourceIndex] ?? set.sources[0]) : undefined;
  const platform = source?.platform;

  const started = useRef(false);
  useEffect(() => {
    if (autoStart && set && !started.current) {
      started.current = true;
      if (startAt !== null) playFrom(set, startAt);
      else play(set);
    }
  }, [autoStart, startAt, set, play, playFrom]);

  // Leaving the page stops the player (it lives on this page only).
  useEffect(() => () => stop(), [stop]);

  // Listening from a moment: Mixcloud and SoundCloud move through their widget API.
  useEffect(() => {
    if (!seek || !frameRef.current || (platform !== "mixcloud" && platform !== "soundcloud")) {
      return;
    }
    seekEmbed(platform, frameRef.current, seek.seconds).catch(() => {
      // The embed keeps playing from where it is; the visitor can still seek in it.
    });
  }, [seek, platform, source?.embedUrl]);

  if (!set) return null;

  if (source) {
    const video = source.platform === "youtube";
    // YouTube takes the start time in the address, so the embed reloads at that moment.
    const src = video && seek ? youtubeFrom(source.embedUrl, seek.seconds) : source.embedUrl;
    return (
      <section aria-label="Player" className="mt-8 max-w-4xl">
        {set.sources.length > 1 ? (
          <div role="group" aria-label="Choose a source" className="mb-3 flex flex-wrap gap-2">
            {set.sources.map((s, index) => (
              <Button
                key={s.url}
                type="button"
                size="sm"
                variant={s.url === source.url ? "default" : "outline"}
                aria-pressed={s.url === source.url}
                onClick={() => chooseSource(index)}
              >
                {s.platformName}
              </Button>
            ))}
          </div>
        ) : null}
        <iframe
          ref={frameRef}
          key={video ? src : source.embedUrl}
          src={src}
          title={`${set.title} on ${source.platformName}`}
          className={cn("rounded-lg border-0 bg-card", frameClass[source.platform])}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
        />
        <p className="mt-2 text-sm text-muted-foreground">
          Click a time in the tracklist to jump there. Player not loading or blocked?{" "}
          <a
            href={source.url}
            rel="nofollow noopener noreferrer"
            target="_blank"
            className="text-primary underline"
          >
            Listen on {source.platformName}
          </a>
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Player"
      className="relative mt-8 flex min-h-44 max-w-4xl flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl bg-black p-6 text-center text-white"
    >
      {set.thumbnailUrl ? (
        <Image
          src={sizedThumbnail(set.thumbnailUrl, "medium")}
          alt=""
          fill
          unoptimized
          priority
          sizes="(min-width: 1024px) 896px, 100vw"
          className="object-cover opacity-35"
        />
      ) : null}
      <div className="relative flex flex-wrap justify-center gap-2">
        {set.sources.map((s, index) => (
          <Button
            key={s.url}
            size="lg"
            onClick={() => {
              play(set);
              chooseSource(index);
            }}
          >
            <Play aria-hidden="true" className="fill-current" /> Play on {s.platformName}
          </Button>
        ))}
      </div>
      <p className="relative max-w-md text-sm text-white/85">
        Loads the {set.sources.map((s) => s.platformName).join(" or ")} player, which may set its
        own cookies. Times in the tracklist play from that moment.
      </p>
    </section>
  );
}
