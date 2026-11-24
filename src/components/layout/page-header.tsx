import type * as React from "react";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: string;
  description?: React.ReactNode;
  /** Optional actions shown next to the title on wide screens, below it on mobile. */
  actions?: React.ReactNode;
  className?: string;
};

/** Standard page title block. Renders the page's only <h1>. */
export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-6 border-b border-border pb-8 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl leading-[1.05] text-balance sm:text-5xl">{title}</h1>
        {description ? (
          <p className="mt-4 max-w-[65ch] text-base text-muted-foreground sm:text-lg">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-3">{actions}</div> : null}
    </div>
  );
}
