"use client";

import { Play, X } from "lucide-react";
import { EmbedNotice } from "@/features/player/embed-notice";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { QuickIdForm } from "@/features/home/components/quick-id-form";
import { EmbedFrame } from "@/features/player/embed-frame";
import { AskTooButton } from "@/features/community/components/ask-too-button";
import { IdStatus } from "@/features/community/components/id-status";
import { usePlayer } from "@/features/player/player";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import type { IdCard } from "@/server/community/id-board";

/**
 * "Know this ID?" on the home page: tracks nobody has named yet. Play starts the set right
 * here, from the ID's moment, with its name and a link to the set above the list, so it is
 * clear what is playing.
 */
export function IdBoard({ cards }: { cards: IdCard[] }) {
  const { current, seek, playFrom, stop } = usePlayer();
  // Which ID's "Name it" form is open.
  const [naming, setNaming] = useState<string | null>(null);
  const playing = current ? cards.find((card) => card.playable?.slug === current.slug) : undefined;

  // The player belongs to this section: leaving the page stops it.
  useEffect(() => () => stop(), [stop]);

  return (
    <section aria-labelledby="ids-heading">
      <div className="grid grid-cols-1 gap-8 rounded-2xl bg-lilac p-6 text-black sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div>
          <h2 id="ids-heading" className="font-cue text-6xl leading-[0.85] sm:text-8xl">
            Know this ID?
          </h2>
          <p className="mt-4 max-w-[40ch]">
            Tracks nobody has named yet. Press play to hear the moment, then tell us what plays — no
            account needed, a moderator checks it.
          </p>
          <EmbedNotice className="mt-3 text-black/70" />
          <Button asChild className="mt-6">
            <Link href="/id-hunter">Open ID Hunter</Link>
          </Button>
        </div>

        <div className="min-w-0 self-end">
          {current && playing ? (
            <div className="mb-4 rounded-xl bg-black p-3 text-white">
              <div className="mb-2 flex items-center gap-3">
                <p className="min-w-0 flex-1 text-sm">
                  <span className="text-white/70">Playing from </span>
                  <span className="tabular font-semibold">
                    {formatTimestamp(seek?.seconds ?? 0)}
                  </span>
                  <span className="text-white/70"> in </span>
                  <Link
                    href={`/sets/${current.slug}?play=1&t=${seek?.seconds ?? 0}` as Route}
                    className="font-semibold underline hover:text-lilac"
                  >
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
                href={`/sets/${current.slug}?play=1&t=${seek?.seconds ?? 0}` as Route}
                className="mt-2 inline-block text-sm font-semibold text-lilac hover:underline"
              >
                Open the set and its tracklist
              </Link>
            </div>
          ) : null}

          {cards.length > 0 ? (
            <ul aria-label="Open IDs">
              {cards.map((card) => {
                const time = card.startSeconds !== null ? formatTimestamp(card.startSeconds) : null;
                const key = `${card.setSlug}-${card.position}`;
                const isPlaying = playing === card && seek?.seconds === card.startSeconds;
                return (
                  <li
                    key={`${card.setSlug}-${card.position}`}
                    className="border-t border-black/20 py-2.5"
                  >
                    <div className="flex items-center gap-3 sm:gap-4">
                      <span className="tabular w-16 shrink-0 text-sm font-semibold">
                        {time ?? `#${card.position}`}
                      </span>
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="tabular shrink-0 rounded-full bg-black px-2.5 py-0.5 text-xs font-bold text-white">
                          ID
                        </span>
                        <IdStatus suggestions={card.suggestions} />
                        <AskTooButton
                          setId={card.setId}
                          position={card.position}
                          asking={card.asking}
                          label={`track ${card.position} of ${card.setTitle}`}
                        />
                        <Link
                          href={`/sets/${card.setSlug}` as Route}
                          className="truncate text-sm font-semibold hover:underline"
                        >
                          {card.setTitle}
                        </Link>
                      </span>
                      <button
                        type="button"
                        onClick={() => setNaming(naming === key ? null : key)}
                        aria-expanded={naming === key}
                        aria-label={`Name it: track ${card.position} of ${card.setTitle}`}
                        className="inline-flex h-10 shrink-0 items-center rounded-full border-2 border-black px-3 text-sm font-bold hover:bg-black hover:text-white focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:outline-none sm:px-4"
                      >
                        Name it
                      </button>
                      {time && card.playable ? (
                        <button
                          type="button"
                          onClick={() => playFrom(card.playable!, card.startSeconds ?? 0)}
                          aria-label={`Play ${card.setTitle} from ${time}`}
                          aria-pressed={isPlaying}
                          title="Listen from this moment"
                          className={
                            isPlaying
                              ? "inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:outline-none"
                              : "inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-black text-white hover:bg-primary focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:outline-none"
                          }
                        >
                          <Play aria-hidden="true" className="ml-0.5 size-4 fill-current" />
                        </button>
                      ) : time ? (
                        <Link
                          href={`/sets/${card.setSlug}?play=1&t=${card.startSeconds}` as Route}
                          aria-label={`Play ${card.setTitle} from ${time}`}
                          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-black text-white hover:bg-primary"
                        >
                          <Play aria-hidden="true" className="ml-0.5 size-4 fill-current" />
                        </Link>
                      ) : null}
                    </div>
                    {naming === key ? (
                      <div className="mt-2.5">
                        <QuickIdForm setId={card.setId} position={card.position} />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="font-semibold">Every track is named right now.</p>
          )}
        </div>
      </div>
    </section>
  );
}
