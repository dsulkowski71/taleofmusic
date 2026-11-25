import { GitMerge } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { ReviewActions } from "@/features/catalog-admin/components/review-actions";
import { listPendingReviews } from "@/server/catalog/review";
import { getDb } from "@/server/db/client";

const kindLabels = { artist: "Artist", track: "Track" } as const;
const reasonLabels: Record<string, string> = {
  exact_name: "same name",
  exact_alias: "same as an alias",
  similar_name: "similar name",
  similar_alias: "similar to an alias",
};

function recordLink(kind: "artist" | "track", record: { id: string; slug: string }): Route {
  return (kind === "artist" ? `/admin/artists/${record.id}` : `/tracks/${record.slug}`) as Route;
}

export default async function AdminReviewPage() {
  if (!isDatabaseConfigured()) {
    return (
      <ErrorState
        asPageTitle
        title="The database isn't connected"
        description="Set DATABASE_URL on the server to review possible duplicates."
      />
    );
  }

  const items = await listPendingReviews(getDb());

  return (
    <>
      <PageHeader
        title="Possible duplicates"
        description="Names that look alike are never merged automatically. Merge only when you are sure both are the same — the newer record moves into the existing one and its address redirects."
      />
      {items.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={GitMerge}
          title="Nothing to review"
          description="When a new artist or track looks like an existing one, it appears here for a decision."
        />
      ) : (
        <ul
          aria-label="Possible duplicates"
          className="mt-2 divide-y divide-border border-b border-border"
        >
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted-foreground">
                  {kindLabels[item.kind]}: similarity {Math.round(item.score * 100)}%
                  {item.reason ? `, ${reasonLabels[item.reason] ?? item.reason}` : null}
                </p>
                <p className="mt-1">
                  <Link
                    href={recordLink(item.kind, item.subject)}
                    className="font-semibold hover:text-primary"
                  >
                    {item.subject.name}
                  </Link>
                  <span className="text-muted-foreground"> (new) may be the same as </span>
                  <Link
                    href={recordLink(item.kind, item.candidate)}
                    className="font-semibold hover:text-primary"
                  >
                    {item.candidate.name}
                  </Link>
                  <span className="text-muted-foreground"> (existing)</span>
                </p>
              </div>
              <ReviewActions
                candidateId={item.id}
                subjectName={item.subject.name}
                candidateName={item.candidate.name}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
