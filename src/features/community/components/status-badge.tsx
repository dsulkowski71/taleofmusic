import { statusLabels, type SubmissionStatus } from "@/features/community/schema";
import { cn } from "@/lib/utils";

const tones: Record<SubmissionStatus, string> = {
  submitted: "border-border text-foreground",
  under_review: "border-primary/60 text-foreground",
  needs_evidence: "border-primary text-primary",
  accepted: "border-primary bg-primary text-primary-foreground",
  rejected: "border-destructive text-destructive",
  duplicate: "border-border text-muted-foreground",
  withdrawn: "border-border text-muted-foreground",
};

export function StatusBadge({ status }: { status: SubmissionStatus }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        tones[status],
      )}
    >
      {statusLabels[status]}
    </span>
  );
}
