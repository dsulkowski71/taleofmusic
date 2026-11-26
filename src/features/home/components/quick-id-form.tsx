"use client";

import { startTransition, useActionState, useId } from "react";
import { submitSuggestionAction, type FormState } from "@/app/account/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";

/**
 * Name an ID straight from the home page: artist and title, no account needed. It becomes a
 * suggestion like any other and waits for a moderator.
 */
export function QuickIdForm({
  setId,
  position,
}: {
  setId: string;
  position: number;
}) {
  const id = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(
    submitSuggestionAction,
    null,
  );

  if (state?.ok) {
    return (
      <p role="status" className="rounded-lg bg-white p-3 text-sm font-semibold">
        {state.message}
      </p>
    );
  }

  const errorFor = (field: string) =>
    state && !state.ok && state.field === field ? state.message : null;

  return (
    <form
      aria-label={`Name track ${position}`}
      className="rounded-xl bg-white p-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
    >
      <input type="hidden" name="setId" value={setId} />
      <input type="hidden" name="kind" value="identification" />
      <input type="hidden" name="position" value={position} />
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <label htmlFor={`${id}-website`}>Website</label>
        <input id={`${id}-website`} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor={`${id}-artist`} className="text-xs font-semibold">
            Artist
          </label>
          <Input id={`${id}-artist`} name="artist" required maxLength={300} autoComplete="off" />
        </div>
        <div className="flex-1">
          <label htmlFor={`${id}-title`} className="text-xs font-semibold">
            Title
          </label>
          <Input id={`${id}-title`} name="title" required maxLength={300} autoComplete="off" />
        </div>
        <Button type="submit" disabled={pending} className="sm:mb-px">
          {pending ? "Sending…" : "Send"}
        </Button>
      </div>
      {state && !state.ok ? (
        <FormMessage tone="error" className="mt-2">
          {errorFor("artist") ?? errorFor("title") ?? state.message}
        </FormMessage>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          No account needed — a moderator checks it before the tracklist changes.
        </p>
      )}
    </form>
  );
}
