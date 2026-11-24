import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Field hint or error under a form control.
 * Link it to the control with `aria-describedby={id}`; errors are announced via role="alert".
 */
function FormMessage({
  className,
  tone = "hint",
  ...props
}: React.ComponentProps<"p"> & { tone?: "hint" | "error" }) {
  return (
    <p
      data-slot="form-message"
      role={tone === "error" ? "alert" : undefined}
      className={cn(
        "text-sm",
        tone === "error" ? "text-destructive" : "text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { FormMessage };
