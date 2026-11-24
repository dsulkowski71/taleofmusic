import type { LucideIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: React.ReactNode;
  /** What the person can do next (link or button). */
  action?: React.ReactNode;
  /** Heading level; use 2 when the page already has an h1. */
  headingLevel?: 2 | 3;
  className?: string;
};

/** Shown when a list or result set has nothing in it — always points to a next step. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  headingLevel = 2,
  className,
}: EmptyStateProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";

  return (
    <div
      className={cn(
        "flex flex-col items-start gap-4 rounded-lg border border-dashed border-input px-6 py-10 sm:px-10",
        className,
      )}
    >
      <Icon className="size-8 text-primary" aria-hidden="true" strokeWidth={1.75} />
      <div>
        <Heading className="text-xl font-bold">{title}</Heading>
        <p className="mt-2 max-w-[60ch] text-muted-foreground">{description}</p>
      </div>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
