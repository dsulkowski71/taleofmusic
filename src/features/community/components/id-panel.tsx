"use client";

import { Headphones } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePlayer } from "@/features/player/player";
import type { PlayableSet } from "@/features/player/types";
import { formatTimestamp } from "@/features/set-editor/timestamps";

export type OpenId = { position: number; startSeconds: number | null };

/**
 * "Know this ID?" beside the tracklist: every unnamed track of this set, with a button that
 * plays the set from that moment and a link to name it.
 */
export function IdPanel({
  slug,
  ids,
  playable,
  canSuggest,
}: {
  slug: string;
  ids: OpenId[];
  playable: PlayableSet | null;
  canSuggest: boolean;
}) {
  const { playFrom } = usePlayer();
  return (
    <aside
      aria-labelledby="id-panel-heading"
      className="rounded-2xl bg-lilac p-5 text-black lg:sticky lg:top-6"
    >
      <h2 id="id-panel-heading" className="font-display text-2xl">
        Know this ID?
      </h2>
      {ids.length === 0 ? (
        <p className="mt-2 text-sm">
          Every track in this set has a name. Spotted a wrong one? Use “Suggest an edit” on its row.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm">
            {ids.length === 1 ? "One track" : `${ids.length} tracks`} nobody has named yet.
            {playable
              ? " Listen to the moment, then tell us what plays."
              : " Tell us what plays."}{" "}
            A moderator checks it before the tracklist changes.
          </p>
          <ol className="mt-4 divide-y divide-black/15 border-y border-black/15">
            {ids.map((id) => (
              <li key={id.position} className="flex items-center gap-2 py-2.5">
                <span className="tabular w-16 shrink-0 font-semibold">
                  {id.startSeconds !== null ? formatTimestamp(id.startSeconds) : "–"}
                </span>
                <span className="min-w-0 flex-1 text-sm">
                  Track {id.position}{" "}
                  <span className="rounded-full bg-signal px-2 py-0.5 text-xs font-bold">ID</span>
                </span>
                {playable && id.startSeconds !== null ? (
                  <button
                    type="button"
                    onClick={() => playFrom(playable, id.startSeconds ?? 0)}
                    aria-label={`Listen to track ${id.position} at ${formatTimestamp(id.startSeconds)}`}
                    title="Listen from here"
                    className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-black text-white hover:bg-primary focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    <Headphones aria-hidden="true" className="size-4" />
                  </button>
                ) : null}
                {canSuggest ? (
                  <Link
                    href={`/sets/${slug}?suggest=${id.position}#suggest` as Route}
                    className="shrink-0 rounded-full border-2 border-black px-3 py-1 text-sm font-semibold hover:bg-black hover:text-white"
                    aria-label={`Name track ${id.position}`}
                  >
                    Name it
                  </Link>
                ) : null}
              </li>
            ))}
          </ol>
        </>
      )}
    </aside>
  );
}
