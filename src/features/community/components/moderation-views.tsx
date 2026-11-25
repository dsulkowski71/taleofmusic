import type { Route } from "next";
import Link from "next/link";
import { CheckCheck } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { ModerationForm } from "@/features/community/components/moderation-form";
import { StatusBadge } from "@/features/community/components/status-badge";
import { SubmissionHistory } from "@/features/community/components/submission-history";
import {
  OPEN_STATUSES,
  statusLabels,
  submissionKindLabels,
  SUBMISSION_STATUSES,
  type SubmissionStatus,
} from "@/features/community/schema";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import { cn } from "@/lib/utils";
import type { SubmissionDetail, SubmissionSummary } from "@/server/community/submissions";

/** Queue of submissions; `base` is /moderation or /admin/moderation. */
export function ModerationQueue({
  items,
  status,
  base,
}: {
  items: SubmissionSummary[];
  status: SubmissionStatus | "open";
  base: string;
}) {
  const filters: (SubmissionStatus | "open")[] = ["open", ...SUBMISSION_STATUSES];
  return (
    <>
      <nav aria-label="Filter by status" className="mt-8 border-b border-border">
        <ul className="-mb-px flex flex-wrap gap-x-5">
          {filters.map((filter) => (
            <li key={filter}>
              <Link
                href={`${base}${filter === "open" ? "" : `?status=${filter}`}` as Route}
                aria-current={filter === status ? "page" : undefined}
                className={cn(
                  "inline-block border-b-2 py-3 text-sm font-semibold",
                  filter === status
                    ? "border-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {filter === "open" ? "Open" : statusLabels[filter]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {items.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={CheckCheck}
          title="Nothing here"
          description="New community suggestions appear here, oldest first."
        />
      ) : (
        <ul aria-label="Submissions" className="mt-6 divide-y divide-border border-y border-border">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
              <div className="min-w-0">
                <Link
                  href={`${base}/${item.id}` as Route}
                  className="font-semibold hover:text-primary"
                >
                  {item.proposal.artist} – {item.proposal.title}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {submissionKindLabels[item.kind]}
                  {item.position ? ` · #${item.position}` : ""}
                  {item.startSeconds !== null
                    ? ` · ${formatTimestamp(item.startSeconds)}`
                    : ""} · {item.set.title} · by {item.submitter.displayName} · votes +
                  {item.votes.up}/−{item.votes.down}
                </p>
              </div>
              <StatusBadge status={item.status} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function ModerationDetail({ item, base }: { item: SubmissionDetail; base: string }) {
  const [artist = "", title = "", version = "", seconds = ""] = (item.snapshot ?? "").split("|");
  const open = OPEN_STATUSES.includes(item.status);
  return (
    <>
      <p className="text-sm">
        <Link href={base as Route} className="text-muted-foreground hover:text-primary">
          ← Queue
        </Link>
      </p>
      <h1 className="font-display mt-4 text-3xl">
        {item.proposal.artist} – {item.proposal.title}
      </h1>
      <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Type</dt>
          <dd className="font-semibold">{submissionKindLabels[item.kind]}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Status</dt>
          <dd>
            <StatusBadge status={item.status} />
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Set</dt>
          <dd className="font-semibold">
            <Link
              href={`/sets/${item.set.slug}` as Route}
              className="hover:text-primary hover:underline"
            >
              {item.set.title}
            </Link>
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Row now (when submitted)</dt>
          <dd className="font-semibold">
            {item.position ? `#${item.position} ` : "New row "}
            {item.snapshot
              ? `${artist || "—"} – ${title || "ID"}${version ? ` (${version})` : ""}${seconds ? ` at ${formatTimestamp(Number(seconds))}` : ""}`
              : null}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Proposed</dt>
          <dd className="font-semibold">
            {item.proposal.artist} – {item.proposal.title}
            {item.proposal.version ? ` (${item.proposal.version})` : ""}
            {item.startSeconds !== null ? ` at ${formatTimestamp(item.startSeconds)}` : ""}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Submitted by · community votes</dt>
          <dd className="font-semibold">
            {item.submitter.displayName} · +{item.votes.up} / −{item.votes.down}
          </dd>
        </div>
      </dl>
      {item.details ? (
        <p className="mt-6 max-w-[65ch] whitespace-pre-line">{item.details}</p>
      ) : null}
      {item.evidence.length > 0 ? (
        <section aria-labelledby="evidence-heading" className="mt-8">
          <h2 id="evidence-heading" className="text-lg font-bold">
            Evidence
          </h2>
          <ul className="mt-2 space-y-2 text-sm">
            {item.evidence.map((e) => (
              <li key={e.id} className="break-words">
                {e.url ? (
                  <a
                    href={e.url}
                    rel="nofollow ugc noopener noreferrer"
                    target="_blank"
                    className="text-primary hover:underline"
                  >
                    {e.url}
                  </a>
                ) : null}
                {e.note ? <span className="block whitespace-pre-line">{e.note}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section aria-labelledby="history-heading" className="mt-8">
        <h2 id="history-heading" className="text-lg font-bold">
          History
        </h2>
        <SubmissionHistory events={item.events} />
      </section>
      {!open ? (
        <p className="mt-8 text-sm text-muted-foreground" role="status">
          Closed — the decision is in the history above.
        </p>
      ) : null}
      {open ? (
        <section aria-labelledby="decision-heading" className="mt-8">
          <h2 id="decision-heading" className="text-lg font-bold">
            Decide
          </h2>
          <ModerationForm
            submissionId={item.id}
            proposal={item.proposal}
            siblings={item.siblings.map((s) => ({ id: s.id, label: s.label }))}
          />
        </section>
      ) : null}
    </>
  );
}

export function parseStatusFilter(value: string | string[] | undefined): SubmissionStatus | "open" {
  return typeof value === "string" && (SUBMISSION_STATUSES as readonly string[]).includes(value)
    ? (value as SubmissionStatus)
    : "open";
}
