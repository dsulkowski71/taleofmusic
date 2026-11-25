"use client";

import { Play } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PlayerSource = {
  platform: "youtube" | "soundcloud" | "mixcloud";
  platformName: string;
  url: string;
  /** Official embed URL built on the server from validated ids; null when unavailable. */
  embedUrl: string | null;
  /** Only allowed platform thumbnails reach this component. */
  thumbnailUrl: string | null;
};

const frameClass: Record<PlayerSource["platform"], string> = {
  youtube: "aspect-video w-full",
  soundcloud: "h-[300px] w-full",
  mixcloud: "h-[120px] w-full",
};

/**
 * Click-to-load player: no third-party iframe (and none of its cookies) until the person
 * asks for it. Several sources of the same performance are offered as tabs.
 */
export function SetPlayer({ sources, title }: { sources: PlayerSource[]; title: string }) {
  const playable = sources.filter((source) => source.embedUrl);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const active = playable[activeIndex];
  if (!active?.embedUrl) return null;

  return (
    <section aria-label="Player" className="mt-8">
      {playable.length > 1 ? (
        <div role="group" aria-label="Choose a source" className="mb-3 flex flex-wrap gap-2">
          {playable.map((source, index) => (
            <Button
              key={source.url}
              type="button"
              size="sm"
              variant={index === activeIndex ? "default" : "outline"}
              aria-pressed={index === activeIndex}
              onClick={() => {
                setActiveIndex(index);
                setLoaded(false);
              }}
            >
              {source.platformName}
            </Button>
          ))}
        </div>
      ) : null}

      {loaded ? (
        <>
          <iframe
            key={active.embedUrl}
            src={active.embedUrl}
            title={`${title} on ${active.platformName}`}
            className={cn("rounded-lg border-0 bg-card", frameClass[active.platform])}
            allow="encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
            loading="lazy"
          />
          <p className="mt-2 text-sm text-muted-foreground">
            Player not loading or blocked?{" "}
            <a
              href={active.url}
              rel="nofollow noopener noreferrer"
              target="_blank"
              className="text-primary underline"
            >
              Listen on {active.platformName}
            </a>
          </p>
        </>
      ) : (
        <div
          className={cn(
            "relative flex w-full max-w-4xl flex-col items-center justify-center gap-4 overflow-hidden rounded-lg border border-border bg-card p-6 text-center",
            active.platform === "youtube" ? "aspect-video" : "min-h-40",
          )}
        >
          {active.thumbnailUrl ? (
            <Image
              src={active.thumbnailUrl}
              alt=""
              fill
              unoptimized
              sizes="(min-width: 1024px) 896px, 100vw"
              className="object-cover opacity-40"
            />
          ) : null}
          <Button size="lg" className="relative" onClick={() => setLoaded(true)}>
            <Play aria-hidden="true" /> Play on {active.platformName}
          </Button>
          <p className="relative max-w-md text-sm text-foreground/80">
            Loads the {active.platformName} player, which may set its own cookies. Press play in it
            to listen.
          </p>
        </div>
      )}
    </section>
  );
}
