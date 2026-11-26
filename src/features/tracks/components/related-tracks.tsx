import type { Route } from "next";
import Link from "next/link";
import type { RelatedTrack } from "@/server/catalog/related";

/** A titled list of track pages, e.g. "Played next to it" or "Tracks they play most". */
export function RelatedTracks({
  id,
  title,
  note,
  tracks,
  countLabel,
}: {
  id: string;
  title: string;
  note?: string;
  tracks: RelatedTrack[];
  countLabel: (count: number) => string;
}) {
  if (tracks.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-xl font-bold">
        {title}
      </h2>
      {note ? <p className="mt-1 text-sm text-muted-foreground">{note}</p> : null}
      <ul className="mt-4 divide-y divide-border border-y border-border">
        {tracks.map((track) => (
          <li key={track.slug} className="flex items-baseline justify-between gap-4 py-2.5">
            <span className="min-w-0">
              <Link
                href={`/tracks/${track.slug}` as Route}
                className="font-semibold hover:text-primary hover:underline"
              >
                {track.title}
                {track.version ? ` (${track.version})` : ""}
              </Link>
              {track.artist ? (
                <span className="block truncate text-sm text-muted-foreground">{track.artist}</span>
              ) : null}
            </span>
            <span className="tabular shrink-0 text-sm text-muted-foreground">
              {countLabel(track.count)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
