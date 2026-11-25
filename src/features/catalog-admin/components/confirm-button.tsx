"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Two-step button for destructive actions: the first click asks, the second does it.
 * No browser dialogs — the question stays on the page and is read by screen readers.
 */
export function ConfirmButton({
  label,
  confirmLabel,
  question,
  onConfirm,
  disabled,
  ariaLabel,
  size = "sm",
  variant = "outline",
}: {
  label: React.ReactNode;
  confirmLabel: string;
  question: string;
  onConfirm: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  size?: "sm" | "default" | "icon";
  variant?: "outline" | "default" | "ghost" | "destructive";
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button
        type="button"
        size={size}
        variant={variant}
        disabled={disabled}
        aria-label={ariaLabel}
        onClick={() => setAsking(true)}
      >
        {label}
      </Button>
    );
  }
  return (
    <span role="group" aria-label={question} className="inline-flex flex-wrap items-center gap-2">
      <span className="text-sm">{question}</span>
      <Button
        type="button"
        size="sm"
        variant="destructive"
        disabled={disabled}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setAsking(false)}>
        Cancel
      </Button>
    </span>
  );
}
