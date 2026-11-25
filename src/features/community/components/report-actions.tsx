"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { closeReportAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ReportActions({ reportId }: { reportId: string }) {
  const id = useId();
  const router = useRouter();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const close = (status: "resolved" | "dismissed") =>
    startTransition(async () => {
      const result = await closeReportAction(reportId, status, note);
      setError(result.ok ? null : (result.message ?? "Couldn't save."));
      router.refresh();
    });
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <div className="flex min-w-64 flex-1 flex-col gap-1">
        <label htmlFor={id} className="text-xs font-semibold">
          What was done (internal note)
        </label>
        <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
      </div>
      <Button type="button" size="sm" disabled={pending} onClick={() => close("resolved")}>
        Resolved
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => close("dismissed")}
      >
        Dismiss
      </Button>
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  );
}
