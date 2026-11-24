"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { publishSetAction, unpublishSetAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";

/** Publish / back-to-draft. Publishing makes the set public but keeps it out of search engines. */
export function PublishControls({ setId, isPublished }: { setId: string; isPublished: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const run = (action: typeof publishSetAction) =>
    startTransition(async () => {
      setMessage(null);
      const result = await action(setId);
      if (!result.ok) setMessage(result.message ?? "That didn't work. Try again.");
      router.refresh();
    });

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      {isPublished ? (
        <Button variant="outline" disabled={pending} onClick={() => run(unpublishSetAction)}>
          Move back to draft
        </Button>
      ) : (
        <Button disabled={pending} onClick={() => run(publishSetAction)}>
          Publish
        </Button>
      )}
      {message ? (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      ) : null}
    </div>
  );
}
