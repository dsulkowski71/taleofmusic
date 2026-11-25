"use client";

import { Play } from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { usePlayer } from "@/features/player/player";
import type { PlayableSet } from "@/features/player/types";

/**
 * The set page's player: cover and one Play button per source. Playing happens in the player
 * bar at the bottom of the screen, which keeps going while the visitor browses. No
 * third-party iframe (and none of its cookies) loads until the visitor presses Play.
 */
export function SetPlayer({ set }: { set: PlayableSet | null }) {
  const { current, sourceIndex, play, chooseSource } = usePlayer();
  if (!set) return null;
  const playing = current?.slug === set.slug;
  const playingSource = playing ? current.sources[sourceIndex] : null;

  return (
    <section
      aria-label="Player"
      className="relative mt-8 flex max-w-4xl min-h-44 flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl bg-black p-6 text-center text-white"
    >
      {set.thumbnailUrl ? (
        <Image
          src={set.thumbnailUrl}
          alt=""
          fill
          unoptimized
          sizes="(min-width: 1024px) 896px, 100vw"
          className="object-cover opacity-35"
        />
      ) : null}
      <div className="relative flex flex-wrap justify-center gap-2">
        {set.sources.map((source, index) => (
          <Button
            key={source.url}
            size="lg"
            variant={playingSource?.url === source.url ? "secondary" : "default"}
            aria-pressed={playingSource?.url === source.url}
            onClick={() => {
              play(set);
              chooseSource(index);
            }}
          >
            <Play aria-hidden="true" className="fill-current" /> Play on {source.platformName}
          </Button>
        ))}
      </div>
      <p className="relative max-w-md text-sm text-white/85" role="status">
        {playingSource
          ? `Playing on ${playingSource.platformName} in the player at the bottom — it keeps playing while you browse.`
          : `Plays in the player at the bottom of the screen, which keeps going while you browse. Loads the ${set.sources.map((s) => s.platformName).join(" or ")} player, which may set its own cookies.`}
      </p>
      {playingSource ? (
        <a
          href={playingSource.url}
          rel="nofollow noopener noreferrer"
          target="_blank"
          className="relative text-sm underline"
        >
          Player not loading or blocked? Listen on {playingSource.platformName}
        </a>
      ) : null}
    </section>
  );
}
