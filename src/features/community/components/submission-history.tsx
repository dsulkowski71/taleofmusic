import { StatusBadge } from "@/features/community/components/status-badge";
import { statusLabels, type SubmissionStatus } from "@/features/community/schema";
import type { SubmissionDetail } from "@/server/community/submissions";

const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

function describe(event: SubmissionDetail["events"][number]): string {
  if (event.action === "created") return "Submitted";
  if (event.action === "evidence_added") return "Evidence added";
  return `Status: ${statusLabels[event.toStatus as SubmissionStatus] ?? event.toStatus}`;
}

/** The audit trail of one submission, oldest first. */
export function SubmissionHistory({ events }: { events: SubmissionDetail["events"] }) {
  return (
    <ol className="mt-4 space-y-4 border-l border-border pl-5">
      {events.map((event) => (
        <li key={event.id} className="relative">
          <span
            className="absolute top-1.5 -left-[25px] size-2.5 rounded-full bg-border"
            aria-hidden="true"
          />
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">{describe(event)}</span>
            {event.toStatus && event.action === "status_changed" ? (
              <StatusBadge status={event.toStatus} />
            ) : null}
            <span className="text-muted-foreground">
              {event.actor} ·{" "}
              <time dateTime={event.createdAt.toISOString()}>
                {dateTime.format(event.createdAt)} UTC
              </time>
            </span>
          </p>
          {event.note ? (
            <p className="mt-1 max-w-[65ch] text-sm whitespace-pre-line">
              <span className="text-muted-foreground">Note: </span>
              {event.note}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
