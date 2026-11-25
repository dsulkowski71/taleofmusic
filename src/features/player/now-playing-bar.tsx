"use client";

import { ChevronDown, ChevronUp, SkipBack, SkipForward, X } from "lucide-react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePlayer } from "@/features/player/player";
import { seekEmbed, youtubeFrom } from "@/features/player/seek";
import { cn } from "@/lib/utils";

/** Height of each platform's compact player inside the bar. */
const frameHeight = { mixcloud: 60, soundcloud: 20, youtube: 0 } as const;

/**
 * The site's one player, fixed to the bottom of the screen. It sits in the root layout, so
 * it keeps playing while the visitor browses. Shown only after the visitor presses Play.
 * The platform's own embed does the playing (its controls: play/pause, seek, volume).
 */
export function NowPlayingBar() {
  const { current, sourceIndex, seek, hasPrevious, hasNext, previous, next, chooseSource, stop } =
    usePlayer();
  const [bigVideo, setBigVideo] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const source = current ? (current.sources[sourceIndex] ?? current.sources[0]) : undefined;
  const platform = source?.platform;

  // "Listen from here": Mixcloud and SoundCloud are moved through their widget API.
  useEffect(() => {
    if (!seek || !frameRef.current || (platform !== "mixcloud" && platform !== "soundcloud")) {
      return;
    }
    seekEmbed(platform, frameRef.current, seek.seconds).catch(() => {
      // The embed keeps playing from where it is; the visitor can still seek in it.
    });
  }, [seek, platform, source?.embedUrl]);

  if (!current || !source) return null;
  const video = source.platform === "youtube";
  // YouTube takes the start time in the address, so the embed reloads at that moment.
  const src = video && seek ? youtubeFrom(source.embedUrl, seek.seconds) : source.embedUrl;

  const frame = (
    <iframe
      ref={frameRef}
      key={video ? src : source.embedUrl}
      src={src}
      title={`${current.title} on ${source.platformName}`}
      className={cn("block w-full border-0", video ? "aspect-video" : "")}
      style={video ? undefined : { height: frameHeight[source.platform] }}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
      sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
    />
  );

  return (
    <>
      {/* Keeps the end of the page visible above the bar. */}
      <div aria-hidden="true" className="h-36 sm:h-24" />
      <section
        aria-label="Now playing"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-black text-white shadow-[0_-8px_24px_rgb(0_0_0/0.25)]"
      >
        {video ? (
          <div
            className={cn(
              "absolute right-3 bottom-full mb-3 overflow-hidden rounded-lg bg-black shadow-xl ring-1 ring-white/15 sm:right-6",
              bigVideo ? "w-[min(640px,calc(100vw-1.5rem))]" : "w-64 sm:w-80",
            )}
          >
            {frame}
          </div>
        ) : null}

        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 sm:flex-nowrap">
          <p className="hidden self-stretch bg-white px-5 text-sm font-bold text-black lg:flex lg:items-center">
            Now playing
          </p>

          <div className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 sm:flex-none sm:basis-80 lg:px-0">
            {current.thumbnailUrl ? (
              <Image
                src={current.thumbnailUrl}
                alt=""
                width={44}
                height={44}
                unoptimized
                className="size-11 shrink-0 rounded-md object-cover"
              />
            ) : (
              <span aria-hidden="true" className="size-11 shrink-0 rounded-md bg-primary" />
            )}
            <span className="min-w-0">
              <Link
                href={`/sets/${current.slug}` as Route}
                className="block truncate font-semibold hover:underline"
              >
                {current.title}
              </Link>
              <span className="block truncate text-sm text-white/65">{current.performers}</span>
            </span>
          </div>

          {video ? (
            <p className="hidden flex-1 text-sm text-white/65 sm:block">
              Playing on {source.platformName} — the video is above.
            </p>
          ) : (
            <div className="order-last w-full min-w-0 px-3 pb-2 sm:order-none sm:flex-1 sm:p-0">
              {frame}
            </div>
          )}

          <div className="flex items-center gap-1 pr-2 sm:pr-4">
            {current.sources.length > 1 ? (
              <div role="group" aria-label="Listen on" className="mr-2 flex gap-1">
                {current.sources.map((s, index) => (
                  <button
                    key={s.url}
                    type="button"
                    aria-pressed={index === sourceIndex}
                    onClick={() => chooseSource(index)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-xs font-semibold",
                      index === sourceIndex
                        ? "bg-white text-black"
                        : "text-white/75 ring-1 ring-white/25 hover:bg-white/10",
                    )}
                  >
                    {s.platformName}
                  </button>
                ))}
              </div>
            ) : null}
            <BarButton label="Previous set" onClick={previous} disabled={!hasPrevious}>
              <SkipBack aria-hidden="true" className="size-5" />
            </BarButton>
            <BarButton label="Next set" onClick={next} disabled={!hasNext}>
              <SkipForward aria-hidden="true" className="size-5" />
            </BarButton>
            {video ? (
              <BarButton
                label={bigVideo ? "Smaller video" : "Bigger video"}
                onClick={() => setBigVideo((v) => !v)}
              >
                {bigVideo ? (
                  <ChevronDown aria-hidden="true" className="size-5" />
                ) : (
                  <ChevronUp aria-hidden="true" className="size-5" />
                )}
              </BarButton>
            ) : null}
            <BarButton label="Close the player" onClick={stop}>
              <X aria-hidden="true" className="size-5" />
            </BarButton>
          </div>
        </div>
      </section>
    </>
  );
}

function BarButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex size-10 items-center justify-center rounded-full text-white hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:opacity-35"
    >
      {children}
    </button>
  );
}
