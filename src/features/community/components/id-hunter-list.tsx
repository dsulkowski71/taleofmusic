"use client";

import { AskTooButton } from "@/features/community/components/ask-too-button";
import { Disc3 } from "lucide-react";
import { EmbedNotice } from "@/features/player/embed-notice";
import type { Route } from "next";
import Image from "next/image";
import { sizedThumbnail } from "@/features/dj-sets/thumbnails";
import Link from "next/link";
import { useState } from "react";
import { genreName } from "@/features/genres/genres";
import { QuickIdForm } from "@/features/home/components/quick-id-form";
import { NowPlayingPanel } from "@/features/player/now-playing-panel";
import { PlayMomentButton } from "@/features/player/play-moment-button";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import type { IdCard } from "@/server/community/id-board";

/**
 * Open IDs grouped by set: cover and set first, then each ID with its moment, the named tracks
 * around it, Play from that moment and an inline form to name it.
 */
export function IdHunterList({ cards }: { cards: IdCard[] }) {
  const [naming, setNaming] = useState<string | null>(null);
  const groups: { set: IdCard; ids: IdCard[] }[] = [];
  for (const card of cards) {
    const group = groups.find((g) => g.set.setSlug === card.setSlug);
    if (group) group.ids.push(card);
    else groups.push({ set: card, ids: [card] });
  }

  return (
    <div>
      <div className="z-20 lg:sticky lg:top-3">
        <NowPlayingPanel slugs={groups.map((g) => g.set.setSlug)} />
      </div>
      <EmbedNotice className="mb-3" />
      <ul aria-label="Open IDs by set" className="space-y-6">
        {groups.map(({ set, ids }) => (
          <li key={set.setSlug} className="overflow-hidden rounded-2xl bg-card ring-1 ring-border">
            <div className="flex items-center gap-4 border-b border-border p-4">
              {set.thumbnailUrl ? (
                <Image
                  src={sizedThumbnail(set.thumbnailUrl, "small")}
                  alt=""
                  width={64}
                  height={64}
                  unoptimized
                  className="size-16 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-black text-white"
                >
                  <Disc3 className="size-7" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="text-lg leading-snug font-bold">
                  <Link
                    href={`/sets/${set.setSlug}` as Route}
                    className="hover:text-primary hover:underline"
                  >
                    {set.setTitle}
                  </Link>
                </h2>
                <p className="text-sm text-muted-foreground">
                  {ids.length} open {ids.length === 1 ? "ID" : "IDs"}
                  {set.genres[0] ? `, ${genreName(set.genres[0])}` : ""}
                </p>
              </div>
            </div>
            <ul>
              {ids.map((card) => {
                const key = `${card.setSlug}-${card.position}`;
                const time = card.startSeconds !== null ? formatTimestamp(card.startSeconds) : null;
                return (
                  <li key={key} className="border-b border-border px-4 py-3 last:border-0">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <span className="tabular font-cue w-20 shrink-0 text-3xl leading-none">
                        {time ?? "––:––"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="rounded-full bg-signal px-2.5 py-0.5 text-xs font-bold text-black">
                            ID
                          </span>
                          <span className="font-semibold">Track {card.position}</span>
                          <AskTooButton
                            setId={card.setId}
                            position={card.position}
                            asking={card.asking}
                            label={`track ${card.position} of ${card.setTitle}`}
                            className="h-7"
                          />
                          {card.suggestions > 0 ? (
                            <span className="text-xs text-muted-foreground">
                              {card.suggestions} {card.suggestions === 1 ? "guess" : "guesses"}{" "}
                              waiting
                            </span>
                          ) : null}
                        </p>
                        {card.before || card.after ? (
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            {card.before ? <>After {card.before}</> : null}
                            {card.before && card.after ? "; " : null}
                            {card.after ? <>before {card.after}</> : null}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/sets/${card.setSlug}?suggest=${card.position}#suggest` as Route}
                          title="Open this ID in the set's tracklist"
                          className="hidden text-sm text-muted-foreground underline hover:text-primary sm:inline"
                        >
                          I know this track
                        </Link>
                        <button
                          type="button"
                          onClick={() => setNaming(naming === key ? null : key)}
                          aria-expanded={naming === key}
                          aria-label={`Name it: track ${card.position} of ${card.setTitle}`}
                          className="inline-flex h-10 items-center rounded-full border-2 border-foreground px-4 text-sm font-bold hover:bg-foreground hover:text-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                        >
                          Name it
                        </button>
                        {card.startSeconds !== null ? (
                          <PlayMomentButton
                            set={card.playable}
                            slug={card.setSlug}
                            title={card.setTitle}
                            seconds={card.startSeconds}
                          />
                        ) : null}
                      </div>
                    </div>
                    {naming === key ? (
                      <div className="mt-3 rounded-xl bg-lilac p-2">
                        <QuickIdForm setId={card.setId} position={card.position} />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
