"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { decideMediaLinkAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";

export function MediaLinkActions({ linkId, label }: { linkId: string; label: string }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const decide = (decision: "accepted" | "rejected") =>
    startTransition(async () => {
      const result = await decideMediaLinkAction(linkId, decision);
      if (!result.ok) {
        setMessage(result.message ?? "Couldn't save the decision.");
        return;
      }
      router.refresh();
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        disabled={pending}
        onClick={() => decide("accepted")}
        aria-label={`Accept ${label}`}
      >
        Accept
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => decide("rejected")}
        aria-label={`Reject ${label}`}
      >
        Reject
      </Button>
      {message ? <FormMessage tone="error">{message}</FormMessage> : null}
    </div>
  );
}
