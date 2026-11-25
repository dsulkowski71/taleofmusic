"use client";

import { useActionState, useId } from "react";
import { addEvidenceAction, type FormState } from "@/app/account/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

/** Lets the submitter add a link or a note while the submission is open. */
export function EvidenceForm({ submissionId }: { submissionId: string }) {
  const id = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(addEvidenceAction, null);
  return (
    <form action={action} className="mt-4 max-w-2xl space-y-4">
      <input type="hidden" name="submissionId" value={submissionId} />
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-url`} className="text-sm font-semibold">
          Link (optional)
        </label>
        <Input
          id={`${id}-url`}
          name="url"
          type="url"
          inputMode="url"
          placeholder="https://"
          maxLength={2048}
        />
        <FormMessage>
          For example the track on a label page, a video where it plays, or a Shazam result.
        </FormMessage>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-note`} className="text-sm font-semibold">
          Note (optional)
        </label>
        <Textarea id={`${id}-note`} name="note" rows={3} maxLength={1000} />
      </div>
      {state ? <FormMessage tone={state.ok ? "hint" : "error"}>{state.message}</FormMessage> : null}
      <Button type="submit" variant="outline" disabled={pending}>
        Add evidence
      </Button>
    </form>
  );
}
