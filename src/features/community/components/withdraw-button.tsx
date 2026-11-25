"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { withdrawSubmissionAction } from "@/app/account/actions";
import { FormMessage } from "@/components/ui/form-message";
import { ConfirmButton } from "@/features/catalog-admin/components/confirm-button";

/** Lets the submitter take back an open suggestion (asks once more first). */
export function WithdrawButton({ submissionId }: { submissionId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="mt-4 space-y-2">
      <ConfirmButton
        label="Withdraw this suggestion"
        confirmLabel="Withdraw"
        question="Withdraw it? Moderators won't review it any more."
        disabled={pending}
        onConfirm={() =>
          startTransition(async () => {
            const result = await withdrawSubmissionAction(submissionId);
            if (!result?.ok) {
              setMessage(result?.message ?? "Couldn't withdraw the suggestion.");
              return;
            }
            setMessage(null);
            router.refresh();
          })
        }
      />
      {message ? <FormMessage tone="error">{message}</FormMessage> : null}
    </div>
  );
}
