"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { applyMigrationsAction } from "@/app/admin/actions";
import { FormMessage } from "@/components/ui/form-message";
import { ConfirmButton } from "@/features/catalog-admin/components/confirm-button";

/** Applies pending schema migrations after a second confirmation. */
export function ApplyMigrations({ count }: { count: number }) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="mt-4 space-y-2">
      <ConfirmButton
        label={`Apply ${count} migration${count === 1 ? "" : "s"}`}
        confirmLabel="Apply now"
        question="Change the live database schema now? Take a backup first if there is data."
        variant="default"
        disabled={pending}
        onConfirm={() =>
          startTransition(async () => {
            const result = await applyMigrationsAction();
            setMessage({
              ok: result.ok,
              text: result.message ?? (result.ok ? "Done." : "Failed."),
            });
            router.refresh();
          })
        }
      />
      {message ? (
        <FormMessage tone={message.ok ? "hint" : "error"}>{message.text}</FormMessage>
      ) : null}
    </div>
  );
}
