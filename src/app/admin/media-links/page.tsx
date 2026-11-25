import { Link2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { MediaLinkActions } from "@/features/catalog-admin/components/media-link-actions";
import { mediaPlatformNames } from "@/features/tracks/media-links";
import { listPendingMediaLinks } from "@/server/community/media-links";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

/** Links members added to verified tracks, waiting for a check. */
export default async function MediaLinksPage() {
  const items = await listPendingMediaLinks(getDb());
  return (
    <>
      <PageHeader
        title="Media links"
        description="Open each link and check it's the same track and version. Accepted links show on the track and in tracklists."
      />
      {items.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Link2}
          title="No links to check"
          description="Links members add from a tracklist row appear here."
        />
      ) : (
        <ul aria-label="Media links" className="mt-6 divide-y divide-border border-y border-border">
          {items.map((item) => {
            const track = item.track.version
              ? `${item.track.title} (${item.track.version})`
              : item.track.title;
            return (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-4 py-4">
                <div className="min-w-0">
                  <Link
                    href={`/tracks/${item.track.slug}` as Route}
                    className="font-semibold hover:text-primary"
                  >
                    {track}
                  </Link>
                  <p className="text-sm break-all">
                    {mediaPlatformNames[item.platform]}:{" "}
                    <a
                      href={item.url}
                      target="_blank"
                      rel="nofollow noopener noreferrer"
                      className="text-primary underline"
                    >
                      {item.url}
                    </a>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {item.set ? <>From {item.set.title} · </> : null}by{" "}
                    {item.submitter ?? "deleted account"}
                  </p>
                </div>
                <MediaLinkActions
                  linkId={item.id}
                  label={`${mediaPlatformNames[item.platform]} link for ${track}`}
                />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
