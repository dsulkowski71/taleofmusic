import type { Metadata, Route } from "next";
import Link from "next/link";
import { after } from "next/server";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { isDatabaseConfigured, serverEnv } from "@/config/env.server";
import { siteConfig } from "@/config/site";
import { setPlatforms } from "@/features/dj-sets/platforms";
import { SetPlayer } from "@/features/dj-sets/components/set-player";
import { Tracklist } from "@/features/dj-sets/components/tracklist";
import {
  buildSetJsonLd,
  playableSet,
  isAllowedThumbnail,
  serializeJsonLd,
  setDescription,
  setPageHeading,
  setSeoTitle,
} from "@/features/dj-sets/seo";
import { CommunitySection } from "@/features/community/components/community-section";
import { IdPanel } from "@/features/community/components/id-panel";
import { setFormat } from "@/features/dj-sets/set-format";
import { GenreChips } from "@/features/genres/components/genre-chips";
import { genreName } from "@/features/genres/genres";
import { setGenresOf } from "@/server/genres/genres";
import {
  crowdForSet,
  refreshCommentInsights,
  shouldReadComments,
} from "@/server/community/comment-insights";
import { editionName } from "@/features/occasions/seo";
import { absoluteUrl, buildMetadata } from "@/lib/seo/metadata";
import { LikeButton } from "@/features/engagement/like-button";
import { ViewBeacon } from "@/features/engagement/view-beacon";
import { getCurrentUser } from "@/server/auth/session";
import { hasLiked, likeCount, setViews } from "@/server/engagement/engagement";
import { acceptedLinksBySlug } from "@/server/community/media-links";
import { getDb } from "@/server/db/client";
import {
  getPublicSetBySlug,
  type PublicSet,
  type PublicSetLookup,
} from "@/server/sets/public-sets";

// Always rendered on the server from the database (no stale copies after edits).
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{
    suggest?: string | string[];
    play?: string | string[];
    t?: string | string[];
  }>;
};

/** One lookup per request, shared by generateMetadata and the page. */
const lookupSet = cache(async (slug: string): Promise<PublicSetLookup> => {
  if (!isDatabaseConfigured()) return { kind: "not_found" };
  return getPublicSetBySlug(getDb(), slug);
});

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function firstThumbnail(set: PublicSet): string | null {
  return set.sources.map((s) => s.thumbnailUrl).find((url) => isAllowedThumbnail(url)) ?? null;
}

/** Festival edition or event name, as shown on the page. */
function occasionName(set: PublicSet): string | null {
  if (set.festival) return editionName(set.festival.name, set.festival.year, set.festival.label);
  return set.event?.name ?? null;
}

function placeName(set: PublicSet): string | null {
  return set.venue ? [set.venue.name, set.venue.city].filter(Boolean).join(", ") : null;
}

/** Search engines may index a page only when it is published AND passed the quality checks. */
function isIndexable(set: PublicSet): boolean {
  return set.visibility === "published" && set.indexable;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const result = await lookupSet(slug);
  if (result.kind !== "found")
    return { title: "Set not found", robots: { index: false, follow: false } };
  const { set } = result;
  const image = firstThumbnail(set);
  const genres = isDatabaseConfigured() ? await setGenresOf(getDb(), set.id).catch(() => []) : [];
  const topTracks = set.entries
    .filter((e) => e.identification !== "unidentified" && e.artist && e.title)
    .slice(0, 3)
    .map((e) => `${e.artist} – ${e.title}`);
  return buildMetadata({
    title: setSeoTitle(set.displayTitle),
    description: setDescription({
      displayTitle: set.displayTitle,
      trackCount: set.entries.length,
      unidentifiedCount: set.entries.filter((e) => e.identification === "unidentified").length,
      platforms: set.sources.map((s) => s.platform),
      occasion: occasionName(set),
      place: placeName(set),
      performedOn: set.performedOn,
      topTracks,
      genres: genres.map(genreName),
    }),
    path: `/sets/${set.slug}`,
    noIndex: !isIndexable(set),
    follow: true,
    image: image ? { url: image, alt: setPageHeading(set.displayTitle) } : null,
    ogType: "music.playlist",
    shareKicker: "DJ set tracklist",
  });
}

export default async function SetPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const query = await searchParams;
  const suggestParam = query?.suggest;
  // "Play" in a list opens the set here and starts it in the player at the top.
  const autoStart = query?.play === "1";
  // …from a moment of the recording ("Know this ID?" on the home page).
  const startAt =
    typeof query?.t === "string" && /^\d{1,5}$/.test(query.t) ? Number(query.t) : null;
  const suggestPosition = Number(typeof suggestParam === "string" ? suggestParam : NaN);
  const suggestMissing = suggestParam === "missing";
  const result = await lookupSet(slug);
  if (result.kind === "redirect") permanentRedirect(`/sets/${result.slug}` as Route);
  if (result.kind === "not_found") notFound();
  const { set } = result;
  const db = getDb();
  const user = await getCurrentUser();
  const [mediaLinks, plays, likes, liked, genres, crowd] = await Promise.all([
    acceptedLinksBySlug(
      db,
      set.entries.map((e) => e.trackSlug).filter((slug): slug is string => Boolean(slug)),
    ),
    setViews(db, set.id, 30),
    likeCount(db, "set", set.id),
    user ? hasLiked(db, user.id, "set", set.id) : Promise.resolve(false),
    setGenresOf(db, set.id),
    crowdForSet(db, set.id, set.entries),
  ]);
  const published = set.visibility === "published";
  // Comment counts come from YouTube: read them again after the page is sent when they are old.
  if (
    published &&
    serverEnv.YOUTUBE_API_KEY &&
    set.sources.some((s) => s.platform === "youtube") &&
    shouldReadComments(set.id, crowd.fetchedAt)
  ) {
    const key = serverEnv.YOUTUBE_API_KEY;
    after(async () => {
      try {
        await refreshCommentInsights(getDb(), set.id, { youtubeApiKey: key });
      } catch (error) {
        console.error("[comments] could not read comments", error);
      }
    });
  }

  const heading = setPageHeading(set.displayTitle);
  const url = absoluteUrl(`/sets/${set.slug}`);
  const youtube = set.sources.find((s) => s.platform === "youtube");
  const playable = playableSet({
    slug: set.slug,
    title: set.displayTitle,
    performers: set.performers.map((p) => p.name),
    sources: set.sources,
  });

  const place = placeName(set);
  const occasion = set.festival
    ? {
        label: editionName(set.festival.name, set.festival.year, set.festival.label),
        path: set.festival.editionPath,
      }
    : set.event
      ? { label: set.event.name, path: set.event.path }
      : null;

  // Structured data only for published (listed) pages.
  const jsonLd =
    set.visibility === "published"
      ? buildSetJsonLd({
          url,
          siteUrl: siteConfig.url,
          displayTitle: set.displayTitle,
          performers: set.performers.map((p) => p.name),
          publishedAt: set.publishedAt,
          image: firstThumbnail(set),
          tracks: set.entries
            .filter((e) => e.identification !== "unidentified" && e.title)
            .map((e) => ({
              artist: e.artist,
              title: e.title as string,
              url: e.trackSlug ? `${siteConfig.url}/tracks/${e.trackSlug}` : null,
            })),
          genres: genres.map(genreName),
          performance: {
            name: occasionName(set),
            startDate: set.performedOn,
            place: set.venue
              ? { name: set.venue.name, city: set.venue.city, countryCode: set.venue.countryCode }
              : null,
          },
        })
      : null;

  return (
    <article className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-12">
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      ) : null}

      <header className="mt-6 border-b border-border pb-8">
        <h1 className="font-display text-2xl leading-tight sm:text-3xl xl:text-4xl">
          {/* The dash stays at the end of a line, never at the start of the next one. */}
          {heading.replace(/ ([-–—]) /g, "\u00a0$1 ")}{" "}
          <span className="text-muted-foreground">Tracklist</span>
        </h1>
        {(() => {
          const { format, b2b } = setFormat(set);
          return (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 items-center rounded-full border-2 border-foreground px-3 text-sm font-bold">
                {format}
              </span>
              {b2b ? (
                <span className="inline-flex h-8 items-center rounded-full border-2 border-foreground px-3 text-sm font-bold">
                  B2B
                </span>
              ) : null}
              <GenreChips genres={genres} />
            </div>
          );
        })()}
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          {set.performers.length > 0 ? (
            <div>
              <dt className="text-muted-foreground">
                {set.performers.length > 1 ? "Artists" : "Artist"}
              </dt>
              <dd className="font-semibold">
                {set.performers.map((p, index) => (
                  <span key={p.slug}>
                    {index > 0 ? " b2b " : null}
                    {p.isPublic ? (
                      <Link
                        href={`/artists/${p.slug}` as Route}
                        className="hover:text-primary hover:underline"
                      >
                        {p.name}
                      </Link>
                    ) : (
                      p.name
                    )}
                  </span>
                ))}
              </dd>
            </div>
          ) : null}
          {occasion ? (
            <div>
              <dt className="text-muted-foreground">{set.festival ? "Festival" : "Event"}</dt>
              <dd className="font-semibold">
                {occasion.path ? (
                  <Link
                    href={occasion.path as Route}
                    className="hover:text-primary hover:underline"
                  >
                    {occasion.label}
                  </Link>
                ) : (
                  occasion.label
                )}
              </dd>
            </div>
          ) : null}
          {set.stage ? (
            <div>
              <dt className="text-muted-foreground">Stage</dt>
              <dd className="font-semibold">{set.stage.name}</dd>
            </div>
          ) : null}
          {place ? (
            <div>
              <dt className="text-muted-foreground">Venue</dt>
              <dd className="font-semibold">
                {set.venue?.path ? (
                  <Link
                    href={set.venue.path as Route}
                    className="hover:text-primary hover:underline"
                  >
                    {place}
                  </Link>
                ) : (
                  place
                )}
              </dd>
            </div>
          ) : null}
          {set.performedOn ? (
            <div>
              <dt className="text-muted-foreground">Played</dt>
              <dd className="font-semibold">
                <time dateTime={set.performedOn}>
                  {dateFormatter.format(new Date(`${set.performedOn}T00:00:00Z`))}
                </time>
              </dd>
            </div>
          ) : set.uploadedOn ? (
            <div>
              <dt className="text-muted-foreground">Uploaded</dt>
              <dd className="font-semibold">
                <time dateTime={set.uploadedOn}>
                  {dateFormatter.format(new Date(`${set.uploadedOn}T00:00:00Z`))}
                </time>
              </dd>
            </div>
          ) : null}
          <div>
            <dt className="text-muted-foreground">Tracks</dt>
            <dd className="tabular font-semibold">{set.entries.length}</dd>
          </div>
          {published ? (
            <div>
              <dt className="text-muted-foreground">Plays, last 30 days</dt>
              <dd className="tabular font-semibold">{plays}</dd>
            </div>
          ) : null}
        </dl>
        {published ? (
          <div className="mt-5">
            <LikeButton
              kind="set"
              targetId={set.id}
              initialLiked={liked}
              initialCount={likes}
              signedIn={Boolean(user)}
              returnTo={`/sets/${set.slug}`}
            />
          </div>
        ) : null}
      </header>

      {published ? <ViewBeacon setId={set.id} /> : null}
      <SetPlayer set={playable} autoStart={autoStart} startAt={startAt} />

      <div className="mt-12 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section aria-labelledby="tracklist-heading" className="min-w-0">
          <h2 id="tracklist-heading" className="font-display text-2xl sm:text-3xl">
            Tracklist
          </h2>
          <Tracklist
            entries={set.entries}
            youtubeUrl={youtube?.url ?? null}
            suggestPath={set.visibility === "published" ? `/sets/${set.slug}` : undefined}
            actions={
              set.visibility === "published"
                ? { setId: set.id, signedIn: Boolean(user) }
                : undefined
            }
            mediaLinks={mediaLinks}
            playable={playable}
            crowd={crowd.rows}
          />
        </section>
        <IdPanel
          slug={set.slug}
          playable={playable}
          canSuggest={published}
          ids={set.entries
            .filter((e) => e.identification === "unidentified")
            .map((e) => ({ position: e.position, startSeconds: e.startSeconds }))}
        />
      </div>

      {set.visibility === "published" ? (
        <CommunitySection
          set={set}
          initialPosition={Number.isInteger(suggestPosition) ? suggestPosition : undefined}
          initialKind={suggestMissing ? "missing_track" : undefined}
        />
      ) : null}

      <section aria-labelledby="sources-heading" className="mt-12">
        <h2 id="sources-heading" className="text-lg font-bold">
          Listen on
        </h2>
        <ul className="mt-3 flex flex-wrap gap-3">
          {set.sources.map((source) => (
            <li key={source.url}>
              <a
                href={source.url}
                rel="nofollow noopener noreferrer"
                target="_blank"
                className="inline-flex h-10 items-center rounded-md border border-input px-4 text-sm font-semibold hover:border-primary hover:text-primary"
              >
                {setPlatforms[source.platform].name}
              </a>
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-12 text-sm text-muted-foreground">
        Wrong set details or a copyright issue?{" "}
        <Link
          href={`/report?page=${encodeURIComponent(`/sets/${set.slug}`)}` as Route}
          className="text-primary underline"
        >
          Report an error
        </Link>
      </p>
    </article>
  );
}
