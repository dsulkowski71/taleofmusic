import { GitMerge } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { ReviewActions } from "@/features/catalog-admin/components/review-actions";
import {
  AdminPagination,
  AdminSearchForm,
} from "@/features/catalog-admin/components/admin-list-controls";
import { listPendingReviews, REVIEW_KINDS, type ReviewKind } from "@/server/catalog/review";
import { getDb } from "@/server/db/client";

const kindLabels: Record<ReviewKind, string> = {
  artist: "Artist",
  track: "Track",
  festival: "Festival",
  event: "Event",
  venue: "Venue",
};
const reasonLabels: Record<string, string> = {
  exact_name: "same name",
  exact_alias: "same as an alias",
  similar_name: "similar name",
  similar_alias: "similar to an alias",
};

/** Where to check a record before deciding. Venues have no page of their own. */
function recordLink(kind: ReviewKind, record: { id: string; slug: string }): Route | null {
  switch (kind) {
    case "artist":
      return `/admin/artists/${record.id}` as Route;
    case "track":
      return `/tracks/${record.slug}` as Route;
    case "festival":
      return `/festivals/${record.slug}` as Route;
    case "event":
      return `/events/${record.slug}` as Route;
    default:
      return null;
  }
}

function RecordName({
  kind,
  record,
}: {
  kind: ReviewKind;
  record: { id: string; slug: string; name: string };
}) {
  const href = recordLink(kind, record);
  return href ? (
    <Link href={href} className="font-semibold hover:text-primary">
      {record.name}
    </Link>
  ) : (
    <span className="font-semibold">{record.name}</span>
  );
}

type Props = { searchParams: Promise<{ q?: string; kind?: string; page?: string }> };

export default async function AdminReviewPage({ searchParams }: Props) {
  const params = await searchParams;
  const q = (params.q ?? "").slice(0, 100);
  const kind = REVIEW_KINDS.find((k) => k === params.kind);
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  if (!isDatabaseConfigured()) {
    return (
      <ErrorState
        asPageTitle
        title="The database isn't connected"
        description="Set DATABASE_URL on the server to review possible duplicates."
      />
    );
  }

  const items = await listPendingReviews(getDb(), { q, kind, page });

  return (
    <>
      <PageHeader
        title="Possible duplicates"
        description="Names that look alike are never merged automatically. Merge only when you are sure both are the same — the newer record moves into the existing one and its address redirects."
      />
      <AdminSearchForm
        action="/admin/review"
        q={q}
        status={kind ?? "all"}
        statusLabel="Kind"
        statusName="kind"
        statuses={[
          { value: "all", label: "All kinds" },
          ...REVIEW_KINDS.map((k) => ({ value: k, label: kindLabels[k] })),
        ]}
      />
      {items.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={GitMerge}
          title={q || kind ? "No matching items" : "Nothing to review"}
          description="When a new artist, track, festival, event or venue looks like an existing one, it appears here for a decision."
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
                  <RecordName kind={item.kind} record={item.subject} />
                  <span className="text-muted-foreground"> (new) may be the same as </span>
                  <RecordName kind={item.kind} record={item.candidate} />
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
      <AdminPagination
        base="/admin/review"
        params={{ q: q || undefined, kind }}
        page={page}
        hasMore={items.hasMore}
      />
    </>
  );
}
