import type * as React from "react";
import { cn } from "@/lib/utils";

/** Placeholder block shown while content loads. Hidden from assistive technology. */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  );
}

export { Skeleton };
