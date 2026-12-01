"use client";

import Link from "next/link";
import type { Route } from "next";
import { startTransition, useActionState, useId } from "react";
import { addSetAction, type AddSetState } from "@/app/account/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Textarea } from "@/components/ui/textarea";

/**
 * Anyone adds a set (an account is optional): from a recognised link, or with the link typed in
 * the form itself (home page). Saved as a draft for an editor to check.
 */
export function AddSetForm({ url, compact = false }: { url?: string; compact?: boolean }) {
  const id = useId();
  const [state, action, pending] = useActionState<AddSetState, FormData>(addSetAction, null);

  if (state?.ok) {
    const { summary } = state;
    return (
      <div role="status" className="rounded-2xl border border-primary/40 bg-card p-6">
        <h2 className="text-lg font-bold">Thanks — the set is saved for an editor to check</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          An editor checks the name, performers and tracklist, then publishes it
          {state.signedIn ? ". You can follow it in your account." : " — usually within a day."}
        </p>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">Public name</dt>
          <dd className="font-semibold">{summary.title}</dd>
          <dt className="text-muted-foreground">Performers</dt>
          <dd className="font-semibold">{summary.performers}</dd>
          <dt className="text-muted-foreground">Tracks found</dt>
          <dd className="tabular font-semibold">{summary.tracks}</dd>
          {summary.found.length > 0 ? (
            <>
              <dt className="text-muted-foreground">Filled in automatically</dt>
              <dd>{summary.found.join(", ")}</dd>
            </>
          ) : null}
        </dl>
      </div>
    );
  }

  return (
    <form
      action={action}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className={compact ? "space-y-4" : "space-y-4 rounded-2xl border border-border bg-card p-6"}
      noValidate
    >
      {url ? (
        <input type="hidden" name="url" value={url} />
      ) : (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-url`} className="text-sm font-semibold">
            Link to the set (if there is one)
          </label>
          <input
            id={`${id}-url`}
            name="url"
            type="url"
            inputMode="url"
            placeholder="https://www.youtube.com/watch?v=… · soundcloud.com/… · mixcloud.com/…"
            className="h-11 rounded-md border border-input bg-background px-3 text-sm"
          />
        </div>
      )}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={`${id}-website`}>Leave this empty</label>
        <input id={`${id}-website`} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-details`} className="text-sm font-semibold">
          Set name and tracklist
        </label>
        <Textarea
          id={`${id}-details`}
          name="details"
          rows={compact ? 5 : 6}
          maxLength={50_000}
          placeholder={
            "No link? Put the set's name on the first line, then the tracklist, e.g.\nArtist @ Festival 2025\n00:00 Artist – Title\n04:30 ID – ID"
          }
        />
        <p className="text-xs text-muted-foreground">
          With a link, the tracklist is optional. The festival, date, performers and tracks are
          filled in from the link and this text.
        </p>
      </div>
      {state && !state.ok ? (
        <FormMessage tone="error">
          {state.message}{" "}
          {state.existingSlug ? (
            <Link href={`/sets/${state.existingSlug}` as Route} className="underline">
              Open the set
            </Link>
          ) : null}
        </FormMessage>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Reading the set…" : "Add this set"}
        </Button>
        <span className="text-xs text-muted-foreground">
          No account needed. An editor checks every set before it goes live.
        </span>
      </div>
    </form>
  );
}
