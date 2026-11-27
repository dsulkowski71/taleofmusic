import { BadgeCheck, CircleCheck, Flame, MessageCircleQuestion } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { TrackActions } from "@/features/dj-sets/components/track-actions";
import { playStyleBadges } from "@/features/dj-sets/play-styles";
import { youtubeTimeLink } from "@/features/dj-sets/seo";
import { mediaPlatformNames, searchLinks } from "@/features/tracks/media-links";
import type { AcceptedMediaLink } from "@/server/community/media-links";
import { TimeButton } from "@/features/player/time-button";
import { AskTooButton } from "@/features/community/components/ask-too-button";
import { AddToPlaylistButton } from "@/features/playlist/add-to-playlist-button";
import type { PlayableSet } from "@/features/player/types";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import type { PublicSet } from "@/server/sets/public-sets";

type TracklistProps = {
  entries: PublicSet["entries"];
  /** YouTube source URL, used to open the video at a track's time. */
  youtubeUrl: string | null;
  /** Path of the set page; when given, each open row links to the suggestion form. */
  suggestPath?: string;
  /** Published set: row menus (copy link, find the track, add a media link). */
  actions?: { setId: string; signedIn: boolean };
  /** Accepted media links per track slug. */
  mediaLinks?: Record<string, AcceptedMediaLink[]>;
  /** When the set can be played here, times play it from that moment in the player bar. */
  playable?: PlayableSet | null;
  /** From the YouTube comments: how many asked about / loved each row (by position). */
  crowd?: Record<number, { asked: number; loved: number }>;
};

/**
 * Public tracklist. Rows that nobody verified are presented as such — the page never
 * claims that a proposed track is certain. Verified rows link to their track page.
 */
export function Tracklist({
  entries,
  youtubeUrl,
  suggestPath,
  actions,
  mediaLinks = {},
  playable = null,
  crowd = {},
}: TracklistProps) {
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
          const links = entry.trackSlug ? (mediaLinks[entry.trackSlug] ?? []) : [];
          const label =
            isId && !entry.title
              ? `Track ${entry.position}: ${entry.artist ? `${entry.artist} – ` : ""}ID`
              : `Track ${entry.position}: ${[entry.artist, entry.title].filter(Boolean).join(" – ")}`;
          return (
            <li
              key={entry.position}
              id={`t${entry.position}`}
              className="grid scroll-mt-24 grid-cols-[2.5rem_4.5rem_1fr_auto] items-baseline gap-3 py-3 target:bg-accent sm:grid-cols-[3rem_5rem_1fr_auto]"
            >
              <span className="tabular text-sm text-muted-foreground">
                {entry.withPrevious ? (
                  <abbr title="Played together with the previous track" className="no-underline">
                    w/
                  </abbr>
                ) : (
                  `${entry.position}.`
                )}
              </span>
              <span className="tabular text-sm">
                {time ? (
                  playable && entry.startSeconds !== null ? (
                    <TimeButton
                      set={playable}
                      seconds={entry.startSeconds}
                      time={time}
                      track={`track ${entry.position}`}
                    />
                  ) : timeLink ? (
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
                {isId && !entry.title && entry.artist ? (
                  // "ARTBAT & FORS – ID (Doing It For Love)": the artist is known, the track is not
                  // released (or not named) yet. It stays an ID until someone names the release.
                  <span className="break-words">
                    <span className="font-semibold">{entry.artist}</span>
                    {" – "}
                    <abbr
                      title="Not released or not named yet"
                      className="font-semibold no-underline"
                    >
                      ID
                    </abbr>
                    {entry.version ? (
                      <span className="text-muted-foreground"> ({entry.version})</span>
                    ) : null}
                    <span className="ml-2 inline-flex rounded-full border border-black px-2 py-0.5 text-xs font-semibold text-black">
                      Unreleased
                    </span>
                  </span>
                ) : isId && !entry.title ? (
                  <span className="font-semibold">
                    <abbr title="Unidentified track" className="no-underline">
                      ID
                    </abbr>
                    <span className="text-muted-foreground"> – unidentified</span>
                  </span>
                ) : (
                  (() => {
                    const name = (
                      <>
                        {entry.artist ? (
                          <span className="font-semibold">{entry.artist}</span>
                        ) : null}
                        {entry.artist && entry.title ? " – " : null}
                        {entry.title ? <span>{entry.title}</span> : null}
                        {entry.version ? (
                          <span className="text-muted-foreground"> ({entry.version})</span>
                        ) : null}
                      </>
                    );
                    // The whole row text (artist – title (version)) opens the track page.
                    return entry.trackSlug ? (
                      <Link
                        href={`/tracks/${entry.trackSlug}` as Route}
                        className="break-words decoration-primary underline-offset-4 hover:text-primary hover:underline"
                      >
                        {name}
                      </Link>
                    ) : (
                      <span className="break-words">{name}</span>
                    );
                  })()
                )}
                {playStyleBadges[entry.playStyle] ? (
                  <span className="ml-2 inline-flex rounded-full bg-lilac px-2 py-0.5 text-xs font-semibold text-black">
                    {playStyleBadges[entry.playStyle]}
                  </span>
                ) : null}
                {isId && actions ? (
                  <AskTooButton
                    setId={actions.setId}
                    position={entry.position}
                    asking={crowd[entry.position]?.asked ?? 0}
                    label={`track ${entry.position}`}
                    className="ml-2 h-7 align-middle"
                  />
                ) : isId && (crowd[entry.position]?.asked ?? 0) > 0 ? (
                  <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-signal px-2 py-0.5 text-xs font-bold text-black">
                    <MessageCircleQuestion className="size-3.5" aria-hidden="true" />
                    {crowd[entry.position]!.asked} asking
                  </span>
                ) : null}
                {(crowd[entry.position]?.loved ?? 0) >= 2 ? (
                  <span
                    className="ml-2 inline-flex items-center gap-1 rounded-full bg-black px-2 py-0.5 text-xs font-bold text-white"
                    title="A moment people point out in the YouTube comments"
                  >
                    <Flame className="size-3.5 text-signal" aria-hidden="true" />
                    Crowd favourite
                  </span>
                ) : null}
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
                {links.length > 0 ? (
                  <span className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Listen or buy">
                    {links.map((link) => (
                      <a
                        key={link.platform}
                        href={link.url}
                        target="_blank"
                        rel="nofollow noopener noreferrer"
                        className="inline-flex rounded-full border border-input bg-card px-2.5 py-0.5 text-xs font-semibold hover:border-primary hover:text-primary"
                      >
                        {mediaPlatformNames[link.platform]}
                      </a>
                    ))}
                  </span>
                ) : null}
              </span>
              <span className="flex items-start gap-2 self-start">
                {playable && entry.startSeconds !== null ? (
                  <AddToPlaylistButton
                    set={playable}
                    seconds={entry.startSeconds}
                    endSeconds={
                      entries.find(
                        (next) =>
                          next.startSeconds !== null && next.startSeconds > entry.startSeconds!,
                      )?.startSeconds ?? null
                    }
                    label={
                      isId && !entry.title
                        ? "ID"
                        : `${[entry.artist, entry.title].filter(Boolean).join(" – ")}${entry.version ? ` (${entry.version})` : ""}`
                    }
                    trackSlug={entry.trackSlug}
                  />
                ) : null}
                {actions && suggestPath ? (
                  <TrackActions
                    setId={actions.setId}
                    position={entry.position}
                    setPath={suggestPath}
                    trackLabel={label}
                    signedIn={actions.signedIn}
                    canAddLink={entry.identification === "identified" && Boolean(entry.trackSlug)}
                    search={isId ? [] : searchLinks(entry.artist, entry.title)}
                  />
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
