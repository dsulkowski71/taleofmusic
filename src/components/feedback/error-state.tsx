import { TriangleAlert } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

type ErrorStateProps = {
  title: string;
  description: React.ReactNode;
  /** Error reference (Next.js digest) the person can quote when reporting the problem. */
  reference?: string;
  action?: React.ReactNode;
  /** Render the title as the page's h1 (full-page errors) or as h2 (inline errors). */
  asPageTitle?: boolean;
  className?: string;
};

/** Explains what went wrong and how to continue. Never shows technical details. */
export function ErrorState({
  title,
  description,
  reference,
  action,
  asPageTitle = false,
  className,
}: ErrorStateProps) {
  const Heading = asPageTitle ? "h1" : "h2";

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-start gap-4 rounded-lg border border-destructive/40 bg-destructive/5 px-6 py-8 sm:px-10",
        className,
      )}
    >
      <TriangleAlert className="size-8 text-destructive" aria-hidden="true" strokeWidth={1.75} />
      <div>
        <Heading className={cn("font-bold", asPageTitle ? "font-display text-3xl" : "text-xl")}>
          {title}
        </Heading>
        <p className="mt-2 max-w-[60ch] text-muted-foreground">{description}</p>
        {reference ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Error reference: <span className="tabular text-foreground">{reference}</span>
          </p>
        ) : null}
      </div>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
