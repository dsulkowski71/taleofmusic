import { Disc3, MessageSquarePlus, Play } from "lucide-react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { genreName } from "@/features/genres/genres";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import type { IdCard } from "@/server/community/id-board";

/**
 * The home page's main feature: tracks nobody has named yet, each with the moment to listen
 * to and the named tracks around it, so anyone can recognise it and name it.
 */
export function IdBoard({ cards, total }: { cards: IdCard[]; total: number }) {
  return (
    <section aria-labelledby="ids-heading" className="rounded-3xl bg-lilac p-5 text-black sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h2 id="ids-heading" className="font-cue text-6xl leading-[0.85] sm:text-7xl">
            Know this ID?
          </h2>
          <p className="mt-3 max-w-[52ch]">
            Tracks nobody has named yet. Press play to hear the moment, look at what plays around
            it, then name it — no account needed, a moderator checks every answer.
          </p>
        </div>
        <div className="flex items-center gap-4">
          {total > 0 ? (
            <p className="tabular text-sm">
              <span className="font-cue block text-5xl leading-none">{total}</span>
              open {total === 1 ? "ID" : "IDs"}
            </p>
          ) : null}
          <Link
            href="/id-hunter"
            className="inline-flex h-12 items-center rounded-full bg-black px-6 font-bold text-white hover:bg-primary focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            Open ID Hunter
          </Link>
        </div>
      </div>

      {cards.length === 0 ? (
        <p className="mt-6 font-semibold">Every track is named right now. Check back soon.</p>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => {
            const time = card.startSeconds !== null ? formatTimestamp(card.startSeconds) : null;
            return (
              <li
                key={`${card.setSlug}-${card.position}`}
                className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-sm"
              >
                <div className="flex items-center gap-3">
                  {card.thumbnailUrl ? (
                    <Image
                      src={card.thumbnailUrl}
                      alt=""
                      width={48}
                      height={48}
                      unoptimized
                      className="size-12 shrink-0 rounded-lg object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-black text-white"
                    >
                      <Disc3 className="size-6" />
                    </span>
                  )}
                  <span className="min-w-0">
                    <Link
                      href={`/sets/${card.setSlug}` as Route}
                      className="line-clamp-2 text-sm leading-snug font-semibold hover:text-primary hover:underline"
                    >
                      {card.setTitle}
                    </Link>
                    {card.genres[0] ? (
                      <span className="text-xs text-muted-foreground">
                        {genreName(card.genres[0])}
                      </span>
                    ) : null}
                  </span>
                </div>

                <div className="flex items-baseline gap-3">
                  <span className="tabular font-cue text-4xl leading-none">{time ?? "––:––"}</span>
                  <span className="text-sm text-muted-foreground">track {card.position}</span>
                  <span className="ml-auto rounded-full bg-signal px-2.5 py-0.5 text-xs font-bold">
                    ID
                  </span>
                </div>

                {card.before || card.after ? (
                  <dl className="space-y-1 text-xs text-muted-foreground">
                    {card.before ? (
                      <div className="flex gap-1.5">
                        <dt className="shrink-0 font-semibold text-black">After</dt>
                        <dd className="truncate">{card.before}</dd>
                      </div>
                    ) : null}
                    {card.after ? (
                      <div className="flex gap-1.5">
                        <dt className="shrink-0 font-semibold text-black">Before</dt>
                        <dd className="truncate">{card.after}</dd>
                      </div>
                    ) : null}
                  </dl>
                ) : null}

                <div className="mt-auto flex items-center gap-2">
                  {time ? (
                    <Link
                      href={`/sets/${card.setSlug}?play=1&t=${card.startSeconds}` as Route}
                      aria-label={`Play ${card.setTitle} from ${time}`}
                      className="inline-flex h-10 items-center gap-2 rounded-full bg-black px-4 text-sm font-bold text-white hover:bg-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                    >
                      <Play aria-hidden="true" className="size-4 fill-current" /> Play
                    </Link>
                  ) : null}
                  <Link
                    href={`/sets/${card.setSlug}?suggest=${card.position}#suggest` as Route}
                    aria-label={`Name it: track ${card.position} of ${card.setTitle}`}
                    className="inline-flex h-10 items-center gap-2 rounded-full border-2 border-black px-4 text-sm font-bold hover:bg-black hover:text-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    <MessageSquarePlus aria-hidden="true" className="size-4" /> Name it
                  </Link>
                  {card.suggestions > 0 ? (
                    <span className="ml-auto text-xs text-muted-foreground">
                      {card.suggestions} {card.suggestions === 1 ? "guess" : "guesses"} waiting
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
