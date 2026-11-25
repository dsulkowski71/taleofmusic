"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { rebuildTrackFamiliesAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";

/** Gives every remix its original and refreshes which track pages are public. */
export function RebuildTracks() {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="mt-4 space-y-2">
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await rebuildTrackFamiliesAction();
            setMessage({
              ok: result.ok,
              text: result.message ?? (result.ok ? "Done." : "Failed."),
            });
            router.refresh();
          })
        }
      >
        {pending ? "Rebuilding…" : "Rebuild track versions"}
      </Button>
      {message ? (
        <FormMessage tone={message.ok ? "hint" : "error"}>{message.text}</FormMessage>
      ) : null}
    </div>
  );
}
