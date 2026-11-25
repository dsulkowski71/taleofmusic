"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { acceptReviewAction, rejectReviewAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { ConfirmButton } from "@/features/catalog-admin/components/confirm-button";

/** Decision buttons for one possible duplicate. Nothing is merged without this click. */
export function ReviewActions({
  candidateId,
  subjectName,
  candidateName,
}: {
  candidateId: string;
  subjectName: string;
  candidateName: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const decide = (same: boolean) => {
    startTransition(async () => {
      const result = same
        ? await acceptReviewAction(candidateId)
        : await rejectReviewAction(candidateId);
      if (!result.ok) {
        setError(result.message ?? "The decision couldn't be saved.");
        return;
      }
      setError(null);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2">
        <ConfirmButton
          label="Same — merge"
          ariaLabel={`Same: merge ${subjectName} into ${candidateName}`}
          variant="default"
          question={`Merge “${subjectName}” into “${candidateName}”? This can't be undone here.`}
          confirmLabel="Merge"
          disabled={pending}
          onConfirm={() => decide(true)}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => decide(false)}
          aria-label={`Different: keep ${subjectName} and ${candidateName} separate`}
        >
          Different
        </Button>
      </div>
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
