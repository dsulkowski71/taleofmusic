import { ScanSearch } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { isDatabaseConfigured } from "@/config/env.server";
import { youtubeTimeLink } from "@/features/dj-sets/seo";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import { buildMetadata } from "@/lib/seo/metadata";
import { listOpenIds } from "@/server/community/submissions";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const DESCRIPTION = "Unidentified tracks from DJ sets, waiting for someone who knows the ID.";

// A list of open questions, not content pages: kept out of search engines.
export const metadata: Metadata = buildMetadata({
  title: "ID Hunter: Unidentified Tracks",
  description: DESCRIPTION,
  path: "/id-hunter",
  noIndex: true,
});

export default async function IdHunterPage() {
  const ids = isDatabaseConfigured() ? await listOpenIds(getDb()) : [];

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader title="ID Hunter" description={DESCRIPTION} />
      {ids.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={ScanSearch}
          title="No open IDs yet"
          description="When a published tracklist has an unidentified track, it's listed here so anyone who recognises it can submit the ID."
          action={
            <Button asChild>
              <Link href="/sets/new">Add a DJ set</Link>
            </Button>
          }
        />
      ) : (
        <ul
          aria-label="Open IDs"
          className="mt-8 max-w-4xl divide-y divide-border border-y border-border"
        >
          {ids.map((id) => {
            const time = id.startSeconds === null ? null : formatTimestamp(id.startSeconds);
            const listen =
              id.youtubeUrl && id.startSeconds !== null
                ? youtubeTimeLink(id.youtubeUrl, id.startSeconds)
                : null;
            return (
              <li
                key={`${id.setSlug}-${id.position}`}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    ID #{id.position}
                    {time ? (
                      <span className="tabular text-muted-foreground"> at {time}</span>
                    ) : null}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    <Link
                      href={`/sets/${id.setSlug}` as Route}
                      className="hover:text-primary hover:underline"
                    >
                      {id.setTitle}
                    </Link>
                    {id.suggestions > 0
                      ? ` · ${id.suggestions} ${id.suggestions === 1 ? "suggestion" : "suggestions"} waiting`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {listen ? (
                    <Button asChild variant="ghost" size="sm">
                      <a href={listen} rel="nofollow noopener noreferrer" target="_blank">
                        Listen at {time}
                      </a>
                    </Button>
                  ) : null}
                  <Button asChild size="sm">
                    <Link href={`/sets/${id.setSlug}?suggest=${id.position}#suggest` as Route}>
                      I know this track
                    </Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
