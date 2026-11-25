"use client";

import { startTransition, useActionState, useId, useState } from "react";
import { submitSuggestionAction, type FormState } from "@/app/account/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { SubmissionKind } from "@/features/community/schema";

export type SuggestRow = { position: number; label: string; isId: boolean; confirmed: boolean };

type Props = {
  setId: string;
  rows: SuggestRow[];
  /** Row picked from ID Hunter or a tracklist link (?suggest=12). */
  initialPosition?: number;
  /** Opened from "Missing a track". */
  initialKind?: SubmissionKind;
};

const kindOptions: { value: SubmissionKind; label: string; hint: string }[] = [
  { value: "identification", label: "Submit an ID", hint: "you know a track marked ID" },
  { value: "correction", label: "Suggest an edit", hint: "wrong artist, title, version or time" },
  { value: "missing_track", label: "Missing a track", hint: "a track that isn't listed" },
];

/** Community suggestion form. Everything sent here waits for a moderator. */
export function SuggestForm({ setId, rows, initialPosition, initialKind }: Props) {
  const id = useId();
  const initialRow = rows.find((row) => row.position === initialPosition);
  const hasIds = rows.some((row) => row.isId);
  const [kind, setKind] = useState<SubmissionKind>(
    initialKind ??
      (initialRow
        ? initialRow.isId
          ? "identification"
          : "correction"
        : hasIds
          ? "identification"
          : "missing_track"),
  );
  const [state, action, pending] = useActionState<FormState, FormData>(
    submitSuggestionAction,
    null,
  );
  const choices = rows.filter(
    (row) => !row.confirmed && (kind === "identification" ? row.isId : kind === "correction"),
  );
  const errorFor = (field: string) =>
    state && !state.ok && state.field === field ? state.message : null;
  const f = (name: string) => `${id}-${name}`;

  if (state?.ok) {
    return (
      <p role="status" className="mt-4 rounded-md border border-primary/40 p-4">
        {state.message}{" "}
        <a href="/account" className="font-semibold text-primary underline">
          Your suggestions
        </a>
      </p>
    );
  }

  return (
    <form
      action={action}
      // With JavaScript, submit without React's automatic form reset, so a validation
      // message never wipes what the person typed.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="mt-4 max-w-3xl space-y-5"
      noValidate
    >
      <input type="hidden" name="setId" value={setId} />
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={f("website")}>Leave this empty</label>
        <input id={f("website")} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <fieldset>
        <legend className="text-sm font-semibold">What would you like to suggest?</legend>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
          {kindOptions
            .filter((option) => option.value !== "identification" || hasIds)
            .map((option) => (
              <label key={option.value} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="kind"
                  value={option.value}
                  checked={kind === option.value}
                  onChange={() => setKind(option.value)}
                  className="mt-0.5 size-4 accent-[var(--primary)]"
                />
                <span>
                  <span className="font-medium">{option.label}</span>
                  <span className="block text-xs text-muted-foreground">{option.hint}</span>
                </span>
              </label>
            ))}
        </div>
      </fieldset>

      {kind !== "missing_track" ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={f("position")} className="text-sm font-semibold">
            Track in the tracklist
          </label>
          <select
            id={f("position")}
            name="position"
            key={kind}
            defaultValue={
              initialRow && choices.includes(initialRow)
                ? initialRow.position
                : choices[0]?.position
            }
            className="h-10 rounded-md border border-input bg-card px-3 text-sm"
            aria-invalid={errorFor("position") ? true : undefined}
          >
            {choices.map((row) => (
              <option key={row.position} value={row.position}>
                {row.label}
              </option>
            ))}
          </select>
          {errorFor("position") ? (
            <FormMessage tone="error">{errorFor("position")}</FormMessage>
          ) : null}
        </div>
      ) : null}

      {kind === "correction" ? (
        <p className="text-sm text-muted-foreground">
          Fill in only what should change. Empty fields keep what the tracklist says now.
        </p>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-[8rem_1fr_1fr]">
        <div className="flex flex-col gap-2">
          <label htmlFor={f("timestamp")} className="text-sm font-semibold">
            {kind === "missing_track" ? "Time" : "Time (optional)"}
          </label>
          <Input
            id={f("timestamp")}
            name="timestamp"
            placeholder="41:20"
            maxLength={10}
            inputMode="numeric"
          />
          {errorFor("timestamp") ? (
            <FormMessage tone="error">{errorFor("timestamp")}</FormMessage>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={f("artist")} className="text-sm font-semibold">
            Artist
          </label>
          <Input id={f("artist")} name="artist" maxLength={300} autoComplete="off" />
          {errorFor("artist") ? <FormMessage tone="error">{errorFor("artist")}</FormMessage> : null}
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={f("title")} className="text-sm font-semibold">
            Title
          </label>
          <Input id={f("title")} name="title" maxLength={300} autoComplete="off" />
          {errorFor("title") ? <FormMessage tone="error">{errorFor("title")}</FormMessage> : null}
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor={f("version")} className="text-sm font-semibold">
            Version (optional)
          </label>
          <Input id={f("version")} name="version" placeholder="e.g. Extended Mix" maxLength={200} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={f("evidence")} className="text-sm font-semibold">
            Evidence link (optional)
          </label>
          <Input
            id={f("evidence")}
            name="evidenceUrl"
            type="url"
            inputMode="url"
            placeholder="https://"
            maxLength={2048}
          />
          {errorFor("evidenceUrl") ? (
            <FormMessage tone="error">{errorFor("evidenceUrl")}</FormMessage>
          ) : null}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={f("details")} className="text-sm font-semibold">
          How do you know?
        </label>
        <Textarea
          id={f("details")}
          name="details"
          rows={3}
          maxLength={2000}
          required
          aria-describedby={f("details-hint")}
          aria-invalid={errorFor("details") ? true : undefined}
        />
        <p id={f("details-hint")} className="text-xs text-muted-foreground">
          E.g. &ldquo;Played on the label&apos;s radio show&rdquo; or &ldquo;Shazam at 41:20&rdquo;.
          A moderator reads this before deciding.
        </p>
        {errorFor("details") ? <FormMessage tone="error">{errorFor("details")}</FormMessage> : null}
      </div>
      {state && !state.ok && !state.field ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      <Button type="submit" disabled={pending}>
        Send suggestion
      </Button>
      <p className="text-sm text-muted-foreground">
        A moderator checks every suggestion before it changes the tracklist. Votes from other
        members help, but never confirm a track on their own.
      </p>
    </form>
  );
}
