import type { Route } from "next";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { setPlatforms } from "@/features/dj-sets/platforms";
import type { DjSetSummary } from "@/features/dj-sets/types";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatTrackCount(count: number, unidentified: number, verified?: number): string {
  const tracks = `${count} ${count === 1 ? "track" : "tracks"}`;
  const parts = [tracks];
  // Unverified tracklists are labelled as such, never presented as fact.
  if (verified !== undefined && count > 0) {
    parts.push(verified === 0 ? "not verified yet" : `${verified} verified`);
  }
  if (unidentified > 0) parts.push(`${unidentified} unidentified`);
  return parts.join(", ");
}

/** One DJ set in a list. The whole title is the link; details stay plain text. */
export function SetCard({ set }: { set: DjSetSummary }) {
  return (
    <article className="group relative flex flex-col gap-2 border-t border-border py-5">
      <h3 className="text-lg leading-snug font-bold text-balance">
        <Link
          href={`/sets/${set.slug}` as Route}
          className="group-hover:text-primary after:absolute after:inset-0"
        >
          {set.displayTitle}
        </Link>
      </h3>
      <p className="text-sm text-muted-foreground">
        {set.artistNames.join(", ")}
        {set.eventLabel ? <> at {set.eventLabel}</> : null}
      </p>
      <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {set.performedOn ? (
          <div className="flex gap-1.5">
            <dt className="sr-only">Date</dt>
            <dd className="tabular">
              <time dateTime={set.performedOn}>
                {dateFormatter.format(new Date(`${set.performedOn}T00:00:00Z`))}
              </time>
            </dd>
          </div>
        ) : null}
        <div className="flex gap-1.5">
          <dt className="sr-only">Tracklist</dt>
          <dd className="tabular">
            {formatTrackCount(set.trackCount, set.unidentifiedCount, set.verifiedCount)}
          </dd>
        </div>
        {set.sources.length > 0 ? (
          <div className="flex gap-1.5">
            <dt className="sr-only">Listen on</dt>
            <dd className="text-muted-foreground">
              {set.sources.map((id) => setPlatforms[id].name).join(", ")}
            </dd>
          </div>
        ) : null}
      </dl>
    </article>
  );
}

/** Placeholder with the same footprint as SetCard. */
export function SetCardSkeleton() {
  return (
    <div className="flex flex-col gap-3 border-t border-border py-5">
      <Skeleton className="h-6 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-4 w-1/3" />
    </div>
  );
}
