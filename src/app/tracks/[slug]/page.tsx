import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { isDatabaseConfigured } from "@/config/env.server";
import { buildTrackJsonLd } from "@/features/artists/json-ld";
import {
  tidyTrackTitle,
  trackDescription,
  trackDisplayName,
  trackSeoTitle,
} from "@/features/artists/seo";
import { serializeJsonLd, youtubeTimeLink } from "@/features/dj-sets/seo";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import { buildBreadcrumbJsonLd } from "@/features/occasions/json-ld";
import { absoluteUrl, buildMetadata } from "@/lib/seo/metadata";
import {
  getPublicTrackBySlug,
  type PublicTrack,
  type PublicTrackLookup,
} from "@/server/catalog/tracks";
import { mediaPlatformNames, searchLinks } from "@/features/tracks/media-links";
import { LikeButton } from "@/features/engagement/like-button";
import { getCurrentUser } from "@/server/auth/session";
import { acceptedLinksBySlug } from "@/server/community/media-links";
import { hasLiked, likeCount } from "@/server/engagement/engagement";
import { getDb } from "@/server/db/client";
import { GenreChips } from "@/features/genres/components/genre-chips";
import { trackGenres } from "@/server/genres/genres";
import { playedNextTo } from "@/server/catalog/related";
import { RelatedTracks } from "@/features/tracks/components/related-tracks";
import { TrackHeroPlayer } from "@/features/tracks/components/track-hero-player";
import { summarizeSets } from "@/server/sets/public-sets";
import { PlayMomentButton } from "@/features/player/play-moment-button";
import { AddToPlaylistButton } from "@/features/playlist/add-to-playlist-button";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const lookupTrack = cache(async (slug: string): Promise<PublicTrackLookup> => {
  if (!isDatabaseConfigured()) return { kind: "not_found" };
  return getPublicTrackBySlug(getDb(), slug);
});

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function mainArtists(track: PublicTrack) {
  return track.credits.filter((c) => c.role === "main");
}

function nameInput(track: PublicTrack) {
  return {
    artists: mainArtists(track).map((c) => c.name),
    title: track.title,
    version: track.version,
  };
}

function distinctSets(track: PublicTrack): number {
  return new Set(track.appearances.map((a) => a.setSlug)).size;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const result = await lookupTrack(slug);
  if (result.kind !== "found")
    return { title: "Track not found", robots: { index: false, follow: false } };
  const { track } = result;
  return buildMetadata({
    title: trackSeoTitle(nameInput(track)),
    description: trackDescription({
      displayName: trackDisplayName(nameInput(track)),
      sets: distinctSets(track),
    }),
    path: `/tracks/${track.slug}`,
    noIndex: !track.indexable,
    follow: true,
    ogType: "music.song",
    shareKicker: "Track: every DJ set it was played in",
  });
}

function ArtistLinks({ credits }: { credits: PublicTrack["credits"] }) {
  return (
    <>
      {credits.map((credit, index) => (
        <span key={`${credit.slug}-${credit.role}`}>
          {index > 0 ? ", " : null}
          {credit.isPublic ? (
            <Link
              href={`/artists/${credit.slug}` as Route}
              className="hover:text-primary hover:underline"
            >
              {credit.name}
            </Link>
          ) : (
            credit.name
          )}
        </span>
      ))}
    </>
  );
}

export default async function TrackPage({ params }: Props) {
  const { slug } = await params;
  const result = await lookupTrack(slug);
  if (result.kind === "redirect") permanentRedirect(`/tracks/${result.slug}` as Route);
  if (result.kind === "not_found") notFound();
  const { track } = result;
  const db = getDb();
  const user = await getCurrentUser();
  const [linkMap, likes, liked, genres] = await Promise.all([
    acceptedLinksBySlug(db, [track.slug]),
    likeCount(db, "track", track.id),
    user ? hasLiked(db, user.id, "track", track.id) : Promise.resolve(false),
    trackGenres(db, track.id),
  ]);
  const neighbours = await playedNextTo(db, track.id);
  // The sets' embeds, so Play can start each set right here from the track's moment.
  const playables = new Map(
    (await summarizeSets(db, [...new Set(track.appearances.map((a) => a.setId))])).flatMap((set) =>
      set.playable
        ? [[track.appearances.find((a) => a.setSlug === set.slug)!.setId, set.playable] as const]
        : [],
    ),
  );
  const links = linkMap[track.slug] ?? [];
  // The top player: the first set that can play here, ready at the track's moment.
  const heroAppearance = track.appearances.find(
    (a) => a.startSeconds !== null && playables.has(a.setId),
  );
  const heroMoment = heroAppearance
    ? { set: playables.get(heroAppearance.setId)!, seconds: heroAppearance.startSeconds! }
    : null;

  const url = absoluteUrl(`/tracks/${track.slug}`);
  const main = mainArtists(track);
  const featured = track.credits.filter((c) => c.role === "featured");
  const remixers = track.credits.filter((c) => c.role === "remixer");
  const title = track.version
    ? `${tidyTrackTitle(track.title)} (${track.version})`
    : tidyTrackTitle(track.title);
  const jsonLd = track.indexable
    ? buildTrackJsonLd({
        url,
        title: track.title,
        version: track.version,
        artists: main.map((c) => ({
          name: c.name,
          url: c.isPublic ? absoluteUrl(`/artists/${c.slug}`) : null,
        })),
      })
    : null;

  return (
    <article className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd([
              jsonLd,
              buildBreadcrumbJsonLd([
                { name: "Home", url: absoluteUrl("/") },
                { name: "Tracks", url: absoluteUrl("/tracks") },
                { name: title, url },
              ]),
            ]),
          }}
        />
      ) : null}
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Tracks", href: "/tracks" },
          { label: trackDisplayName(nameInput(track)) },
        ]}
      />

      <header className="mt-6 grid gap-8 border-b border-border pb-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="min-w-0">
          {main.length > 0 ? (
            <p className="text-lg font-semibold">
              <ArtistLinks credits={main} />
              {featured.length > 0 ? (
                <>
                  {" "}
                  <span className="font-normal text-muted-foreground">feat.</span>{" "}
                  <ArtistLinks credits={featured} />
                </>
              ) : null}
            </p>
          ) : null}
          <h1 className="font-display mt-2 max-w-4xl text-3xl leading-[1.05] text-balance sm:text-5xl">
            {title}
          </h1>
          <GenreChips genres={genres} className="mt-4" />
          {remixers.length > 0 ? (
            <p className="mt-4 text-muted-foreground">
              Remix by{" "}
              <span className="text-foreground">
                <ArtistLinks credits={remixers} />
              </span>
            </p>
          ) : null}
          {(() => {
            const find = searchLinks(main.map((c) => c.name).join(", ") || null, track.title);
            const chip =
              "inline-flex rounded-full border border-input bg-card px-3 py-1 text-sm font-semibold hover:border-primary hover:text-primary";
            return (
              <div className="mt-6 space-y-3 text-sm">
                <LikeButton
                  kind="track"
                  targetId={track.id}
                  initialLiked={liked}
                  initialCount={likes}
                  signedIn={Boolean(user)}
                  returnTo={`/tracks/${track.slug}`}
                />
                {links.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">Listen or buy</span>
                    {links.map((link) => (
                      <a
                        key={link.platform}
                        href={link.url}
                        target="_blank"
                        rel="nofollow noopener noreferrer"
                        className={chip}
                      >
                        {mediaPlatformNames[link.platform]}
                      </a>
                    ))}
                  </div>
                ) : null}
                {find.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">Find it on</span>
                    {find.map((item) => (
                      <a
                        key={item.name}
                        href={item.url}
                        target="_blank"
                        rel="nofollow noopener noreferrer"
                        className={chip}
                      >
                        {item.name}
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })()}
        </div>
        {heroMoment ? (
          <TrackHeroPlayer
            set={heroMoment.set}
            seconds={heroMoment.seconds}
            slugs={track.appearances.map((a) => a.setSlug)}
          />
        ) : null}
      </header>

      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="played-heading">
          <h2 id="played-heading" className="text-xl font-bold">
            Played in {distinctSets(track)} {distinctSets(track) === 1 ? "DJ set" : "DJ sets"}
          </h2>
          <ul className="mt-4 divide-y divide-border border-y border-border">
            {track.appearances.map((appearance, index) => {
              const time =
                appearance.startSeconds === null ? null : formatTimestamp(appearance.startSeconds);
              const timeLink =
                appearance.youtubeUrl && appearance.startSeconds !== null
                  ? youtubeTimeLink(appearance.youtubeUrl, appearance.startSeconds)
                  : null;
              return (
                <li
                  key={`${appearance.setSlug}-${index}`}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3"
                >
                  <span className="min-w-0">
                    <Link
                      href={`/sets/${appearance.setSlug}` as Route}
                      className="font-semibold hover:text-primary"
                    >
                      {appearance.setTitle}
                    </Link>
                    {appearance.performedOn ? (
                      <time
                        dateTime={appearance.performedOn}
                        className="tabular ml-3 text-sm text-muted-foreground"
                      >
                        {dateFormatter.format(new Date(`${appearance.performedOn}T00:00:00Z`))}
                      </time>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-3">
                    {time ? (
                      timeLink ? (
                        <a
                          href={timeLink}
                          rel="nofollow noopener noreferrer"
                          target="_blank"
                          className="tabular text-sm text-muted-foreground hover:underline"
                          aria-label={`Played at ${time} — open on YouTube at this time`}
                        >
                          at {time}
                        </a>
                      ) : (
                        <span className="tabular text-sm text-muted-foreground">at {time}</span>
                      )
                    ) : null}
                    {appearance.startSeconds !== null && playables.get(appearance.setId) ? (
                      <AddToPlaylistButton
                        set={playables.get(appearance.setId)!}
                        seconds={appearance.startSeconds}
                        endSeconds={appearance.endSeconds}
                        label={`${main.map((c) => c.name).join(" & ")}${main.length > 0 ? " – " : ""}${title}`}
                        trackSlug={track.slug}
                      />
                    ) : null}
                    {appearance.startSeconds !== null ? (
                      <PlayMomentButton
                        set={playables.get(appearance.setId) ?? null}
                        slug={appearance.setSlug}
                        title={appearance.setTitle}
                        seconds={appearance.startSeconds}
                      />
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {track.versions.length > 0 ? (
          <section aria-labelledby="versions-heading">
            <h2 id="versions-heading" className="text-xl font-bold">
              Every version of {track.title}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              The original and every remix, edit or version played in published DJ sets.
            </p>
            <ul className="mt-4 divide-y divide-border border-y border-border">
              {track.versions.map((version) => (
                <li key={version.slug} className="flex items-baseline justify-between gap-4 py-3">
                  {version.current ? (
                    <span aria-current="page" className="font-semibold">
                      {version.version ?? "Original"}{" "}
                      <span className="text-sm font-normal text-muted-foreground">(this page)</span>
                    </span>
                  ) : (
                    <Link
                      href={`/tracks/${version.slug}` as Route}
                      className="font-semibold hover:text-primary hover:underline"
                    >
                      {version.version ?? "Original"}
                    </Link>
                  )}
                  <span className="tabular shrink-0 text-sm text-muted-foreground">
                    {version.sets === 0
                      ? "not played on its own yet"
                      : `${version.sets} ${version.sets === 1 ? "set" : "sets"}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <RelatedTracks
          id="neighbours-heading"
          title="Played next to it"
          note="Tracks DJs played right before or after this one."
          tracks={neighbours}
          countLabel={(n) => `${n}×`}
        />
      </div>
    </article>
  );
}
