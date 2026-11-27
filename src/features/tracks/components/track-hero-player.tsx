"use client";

import { Play } from "lucide-react";
import Image from "next/image";
import { sizedThumbnail } from "@/features/dj-sets/thumbnails";
import { EmbedNotice } from "@/features/player/embed-notice";
import { NowPlayingPanel } from "@/features/player/now-playing-panel";
import { usePlayer } from "@/features/player/player";
import type { PlayableSet } from "@/features/player/types";
import { formatTimestamp } from "@/features/set-editor/timestamps";

/**
 * The player at the top of a track page: the set's video ready at the moment the track starts.
 * The platform's player loads on the first press (no third-party cookies before that); Play in
 * the list of sets below plays here too.
 */
export function TrackHeroPlayer({
  set,
  seconds,
  slugs,
}: {
  set: PlayableSet;
  seconds: number;
  /** Every set of this track: whichever of them plays shows here. */
  slugs: readonly string[];
}) {
  const { current, playFrom } = usePlayer();
  const playing = current && slugs.includes(current.slug);
  return (
    <div>
      <NowPlayingPanel slugs={slugs} />
      {playing ? null : (
        <>
          <button
            type="button"
            onClick={() => playFrom(set, seconds)}
            aria-label={`Play from ${formatTimestamp(seconds)} in ${set.title}`}
            className="group relative block aspect-video w-full overflow-hidden rounded-xl bg-black text-left text-white focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            {set.thumbnailUrl ? (
              <Image
                src={sizedThumbnail(set.thumbnailUrl, "medium")}
                alt=""
                fill
                unoptimized
                priority
                sizes="(min-width: 1024px) 28rem, 100vw"
                className="object-cover opacity-70 transition-opacity group-hover:opacity-90"
              />
            ) : null}
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="inline-flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform group-hover:scale-110">
                <Play aria-hidden="true" className="ml-1 size-7 fill-current" />
              </span>
            </span>
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-3 pt-8 text-sm">
              <span className="tabular font-bold">{formatTimestamp(seconds)}</span>
              <span className="text-white/80"> in </span>
              <span className="font-semibold">{set.title}</span>
            </span>
          </button>
          <EmbedNotice className="mt-2" />
        </>
      )}
    </div>
  );
}
