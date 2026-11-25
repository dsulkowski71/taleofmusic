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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminPagination } from "@/features/catalog-admin/components/admin-list-controls";
import {
  MODERATION_QUEUES,
  type ModerationQueueName,
  type SubmissionDetail,
  type SubmissionSummary,
} from "@/server/community/submissions";

const queueLabels: Record<ModerationQueueName, string> = {
  all: "All",
  ids: "IDs",
  edits: "Edits & missing tracks",
};

/** "artist – title (version) at 1:02" from a row snapshot "artist|title|version|seconds". */
function snapshotLabel(snapshot: string | null): string | null {
  if (!snapshot) return null;
  const [artist = "", title = "", version = "", seconds = ""] = snapshot.split("|");
  return `${artist || "—"} – ${title || "ID"}${version ? ` (${version})` : ""}${seconds ? ` at ${formatTimestamp(Number(seconds))}` : ""}`;
}

/** Queue of submissions; `base` is /moderation or /admin/moderation. */
export function ModerationQueue({
  items,
  status,
  queue,
  q,
  page,
  base,
}: {
  items: SubmissionSummary[] & { hasMore: boolean };
  status: SubmissionStatus | "open";
  queue: ModerationQueueName;
  q: string;
  page: number;
  base: string;
}) {
  const filters: (SubmissionStatus | "open")[] = ["open", ...SUBMISSION_STATUSES];
  const href = (next: { status?: SubmissionStatus | "open"; queue?: ModerationQueueName }) => {
    const params = new URLSearchParams();
    const nextQueue = next.queue ?? queue;
    const nextStatus = next.status ?? status;
    if (nextQueue !== "all") params.set("queue", nextQueue);
    if (nextStatus !== "open") params.set("status", nextStatus);
    if (q) params.set("q", q);
    const text = params.toString();
    return `${base}${text ? `?${text}` : ""}` as Route;
  };
  return (
    <>
      <nav aria-label="Queues" className="mt-8">
        <ul className="flex flex-wrap gap-2">
          {MODERATION_QUEUES.map((name) => (
            <li key={name}>
              <Link
                href={href({ queue: name })}
                aria-current={name === queue ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 items-center rounded-md border px-3 text-sm font-semibold",
                  name === queue
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input hover:border-primary",
                )}
              >
                {queueLabels[name]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <nav aria-label="Filter by status" className="mt-4 border-b border-border">
        <ul className="-mb-px flex flex-wrap gap-x-5">
          {filters.map((filter) => (
            <li key={filter}>
              <Link
                href={href({ status: filter })}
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
      <form
        method="get"
        action={base}
        role="search"
        className="mt-4 flex flex-wrap items-end gap-3"
      >
        {queue !== "all" ? <input type="hidden" name="queue" value={queue} /> : null}
        {status !== "open" ? <input type="hidden" name="status" value={status} /> : null}
        <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm font-semibold">
          Search the queue
          <Input name="q" defaultValue={q} maxLength={100} placeholder="Set, artist or title" />
        </label>
        <Button type="submit" variant="outline">
          Apply
        </Button>
      </form>
      {items.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={CheckCheck}
          title="Nothing here"
          description="New community suggestions appear here, oldest first."
        />
      ) : (
        <ul aria-label="Submissions" className="mt-6 divide-y divide-border border-y border-border">
          {items.map((item) => {
            const current = snapshotLabel(item.snapshot);
            return (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                <div className="min-w-0">
                  <Link
                    href={`${base}/${item.id}` as Route}
                    className="font-semibold hover:text-primary"
                  >
                    {item.proposal.artist} – {item.proposal.title}
                    {item.proposal.version ? ` (${item.proposal.version})` : ""}
                  </Link>
                  {item.kind !== "identification" ? (
                    <p className="text-sm">
                      <span className="text-muted-foreground">Now: </span>
                      {current ?? "not in the tracklist (missing track)"}
                    </p>
                  ) : null}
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
            );
          })}
        </ul>
      )}
      <AdminPagination
        base={base}
        params={{
          queue: queue === "all" ? undefined : queue,
          status: status === "open" ? undefined : status,
          q: q || undefined,
        }}
        page={page}
        hasMore={items.hasMore}
      />
    </>
  );
}

export function parseQueue(value: string | string[] | undefined): ModerationQueueName {
  return MODERATION_QUEUES.find((name) => name === value) ?? "all";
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
