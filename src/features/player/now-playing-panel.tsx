"use client";

import { X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect } from "react";
import { EmbedFrame } from "@/features/player/embed-frame";
import { usePlayer } from "@/features/player/player";
import { formatTimestamp } from "@/features/set-editor/timestamps";

/**
 * The player for lists of moments (Know this ID?, a track's sets): which set plays and from
 * when, the embed, and a link to the set. Shown while one of the list's sets plays; leaving the
 * page stops it.
 */
export function NowPlayingPanel({ slugs }: { slugs: readonly string[] }) {
  const { current, seek, stop } = usePlayer();
  useEffect(() => () => stop(), [stop]);
  if (!current || !slugs.includes(current.slug)) return null;
  const at = seek?.seconds ?? 0;
  const setHref = `/sets/${current.slug}?play=1&t=${at}` as Route;
  return (
    <div className="mb-4 rounded-xl bg-black p-3 text-white">
      <div className="mb-2 flex items-center gap-3">
        <p className="min-w-0 flex-1 text-sm">
          <span className="text-white/70">Playing from </span>
          <span className="tabular font-semibold">{formatTimestamp(at)}</span>
          <span className="text-white/70"> in </span>
          <Link href={setHref} className="font-semibold underline hover:text-lilac">
            {current.title}
          </Link>
        </p>
        <button
          type="button"
          onClick={stop}
          aria-label="Stop and close the player"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <EmbedFrame set={current} />
      <Link
        href={setHref}
        className="mt-2 inline-block text-sm font-semibold text-lilac hover:underline"
      >
        Open the set and its tracklist
      </Link>
    </div>
  );
}
