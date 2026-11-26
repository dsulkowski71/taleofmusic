"use client";

import { LoaderCircle } from "lucide-react";
import { EmbedNotice } from "@/features/player/embed-notice";
import type { Route } from "next";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { DjSetSummary } from "@/features/dj-sets/types";
import { SetTile } from "@/features/home/components/set-tile";

const PAGE = 12;

/** The newest sets as covers, loading more on their own while the visitor scrolls. */
export function FreshTracklists({
  initial,
  genres = [],
}: {
  initial: DjSetSummary[];
  /** Genres to filter by (with their number of sets). */
  genres?: { slug: string; name: string; sets: number }[];
}) {
  const [sets, setSets] = useState(initial);
  const [genre, setGenre] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(initial.length >= PAGE);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  const loadMore = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const query = new URLSearchParams({ offset: String(sets.length), limit: String(PAGE) });
      if (genre) query.set("genre", genre);
      const response = await fetch(`/api/sets?${query.toString()}`);
      if (!response.ok) throw new Error(String(response.status));
      const data = (await response.json()) as { sets: DjSetSummary[]; hasMore: boolean };
      setSets((current) => {
        const known = new Set(current.map((s) => s.slug));
        return [...current, ...data.sets.filter((s) => !known.has(s.slug))];
      });
      setHasMore(data.hasMore);
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [sets.length, genre]);

  /** Shows only one genre (or all again): starts the list over. */
  const pick = async (next: string | null) => {
    if (next === genre || busy.current) return;
    busy.current = true;
    setGenre(next);
    setLoading(true);
    setFailed(false);
    try {
      if (next === null) {
        setSets(initial);
        setHasMore(initial.length >= PAGE);
      } else {
        const response = await fetch(`/api/sets?offset=0&limit=${PAGE}&genre=${next}`);
        if (!response.ok) throw new Error(String(response.status));
        const data = (await response.json()) as { sets: DjSetSummary[]; hasMore: boolean };
        setSets(data.sets);
        setHasMore(data.hasMore);
      }
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  // Keeps loading while the visitor scrolls, to the last set.
  const auto = hasMore && !failed;
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !auto) return;
    const observer = new IntersectionObserver(
      (items) => {
        if (items.some((item) => item.isIntersecting)) void loadMore();
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [auto, loadMore]);

  if (initial.length === 0) {
    return (
      <p className="rounded-2xl bg-card p-6 text-muted-foreground">
        No published sets yet. Paste a link above to add the first one.
      </p>
    );
  }

  return (
    <section aria-labelledby="fresh-heading">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="fresh-heading" className="text-xl font-bold sm:text-2xl">
          Fresh tracklists
        </h2>
        <Link href="/sets" className="shrink-0 text-sm font-semibold text-primary hover:underline">
          See all
        </Link>
      </div>
      {genres.length > 0 ? (
        <div role="group" aria-label="Filter by genre" className="mt-3 flex flex-wrap gap-2">
          {[{ slug: null, name: "All", sets: 0 }, ...genres].map((g) => {
            const active = genre === g.slug;
            return (
              <button
                key={g.slug ?? "all"}
                type="button"
                onClick={() => void pick(g.slug)}
                aria-pressed={active}
                className={
                  active
                    ? "h-9 rounded-full bg-black px-4 text-sm font-semibold text-white"
                    : "h-9 rounded-full border border-input bg-background px-4 text-sm font-semibold hover:border-foreground"
                }
              >
                {g.name}
                {g.sets > 0 ? <span className="tabular ml-1.5 opacity-70">{g.sets}</span> : null}
              </button>
            );
          })}
        </div>
      ) : null}
      <EmbedNotice className="mt-2" />
      {sets.length === 0 && !loading ? (
        <p className="mt-4 text-sm text-muted-foreground">No sets in this genre yet.</p>
      ) : null}
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {sets.map((set) => (
          <SetTile key={set.slug} set={set} />
        ))}
      </div>
      <div ref={sentinel} className="mt-6 flex min-h-10 justify-center" aria-live="polite">
        {loading ? (
          <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Loading more sets…
          </span>
        ) : failed ? (
          <Button type="button" variant="outline" onClick={() => void loadMore()}>
            Couldn&apos;t load more — try again
          </Button>
        ) : hasMore && !auto ? (
          <Button asChild variant="outline">
            <Link href={"/sets?page=2" as Route}>See all sets</Link>
          </Button>
        ) : null}
      </div>
    </section>
  );
}
