import { BadgeCheck, CircleCheck } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { youtubeTimeLink } from "@/features/dj-sets/seo";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import type { PublicSet } from "@/server/sets/public-sets";

type TracklistProps = {
  entries: PublicSet["entries"];
  /** YouTube source URL, used to open the video at a track's time. */
  youtubeUrl: string | null;
  /** Path of the set page; when given, each open row links to the suggestion form. */
  suggestPath?: string;
};

/**
 * Public tracklist. Rows that nobody verified are presented as such — the page never
 * claims that a proposed track is certain. Verified rows link to their track page.
 */
export function Tracklist({ entries, youtubeUrl, suggestPath }: TracklistProps) {
  if (entries.length === 0) {
    return (
      <p className="mt-4 text-muted-foreground">
        No tracklist yet. Tracks will appear here once they are added.
      </p>
    );
  }
  const allChecked = entries.every(
    (entry) => entry.officiallyConfirmed || entry.identification === "identified",
  );

  return (
    <>
      {!allChecked ? (
        <p className="mt-3 max-w-[65ch] text-sm text-muted-foreground">
          This tracklist hasn&apos;t been fully verified yet — tracks may be wrong or missing.
          Verified tracks are marked; tracks marked ID are unidentified.
        </p>
      ) : null}
      <ol className="mt-6 divide-y divide-border border-y border-border">
        {entries.map((entry) => {
          const time = entry.startSeconds === null ? null : formatTimestamp(entry.startSeconds);
          const timeLink =
            youtubeUrl && entry.startSeconds !== null
              ? youtubeTimeLink(youtubeUrl, entry.startSeconds)
              : null;
          const isId = entry.identification === "unidentified";
          return (
            <li
              key={entry.position}
              className="grid grid-cols-[2.5rem_4.5rem_1fr] items-baseline gap-3 py-3 sm:grid-cols-[3rem_5rem_1fr]"
            >
              <span className="tabular text-sm text-muted-foreground">{entry.position}.</span>
              <span className="tabular text-sm">
                {time ? (
                  timeLink ? (
                    <a
                      href={timeLink}
                      rel="nofollow noopener noreferrer"
                      target="_blank"
                      className="text-primary hover:underline"
                      aria-label={`${time} — open on YouTube at this time`}
                    >
                      {time}
                    </a>
                  ) : (
                    time
                  )
                ) : (
                  <span className="text-muted-foreground" aria-label="Time unknown">
                    –
                  </span>
                )}
              </span>
              <span className="min-w-0">
                {isId && !entry.title ? (
                  <span className="font-semibold">
                    <abbr title="Unidentified track" className="no-underline">
                      ID
                    </abbr>
                    <span className="text-muted-foreground"> – unidentified</span>
                  </span>
                ) : (
                  <span className="break-words">
                    {entry.artist ? <span className="font-semibold">{entry.artist}</span> : null}
                    {entry.artist && entry.title ? " – " : null}
                    {entry.title ? (
                      entry.trackSlug ? (
                        <Link
                          href={`/tracks/${entry.trackSlug}` as Route}
                          className="hover:text-primary hover:underline"
                        >
                          {entry.title}
                        </Link>
                      ) : (
                        <span>{entry.title}</span>
                      )
                    ) : null}
                    {entry.version ? (
                      <span className="text-muted-foreground"> ({entry.version})</span>
                    ) : null}
                  </span>
                )}
                {entry.officiallyConfirmed ? (
                  <span className="ml-2 inline-flex items-center gap-1 text-xs text-primary">
                    <CircleCheck className="size-3.5" aria-hidden="true" /> Confirmed
                  </span>
                ) : entry.identification === "identified" ? (
                  <span className="ml-2 inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <BadgeCheck className="size-3.5" aria-hidden="true" /> Verified
                  </span>
                ) : null}
                {suggestPath && !entry.officiallyConfirmed ? (
                  <Link
                    href={`${suggestPath}?suggest=${entry.position}#suggest` as Route}
                    className="ml-3 text-xs whitespace-nowrap text-muted-foreground underline hover:text-primary"
                    aria-label={`${isId ? "Submit an ID" : "Suggest an edit"} for track ${entry.position}`}
                  >
                    {isId ? "Submit an ID" : "Suggest an edit"}
                  </Link>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>
      {suggestPath ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Hear a track that isn&apos;t listed?{" "}
          <Link
            href={`${suggestPath}?suggest=missing#suggest` as Route}
            className="text-primary underline"
          >
            Missing a track
          </Link>
        </p>
      ) : null}
    </>
  );
}
