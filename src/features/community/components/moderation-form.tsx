"use client";

import { useActionState, useId, useState } from "react";
import { moderateAction, type ModerationState } from "@/app/moderation/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  MODERATION_ACTIONS,
  moderationActionLabels,
  type ModerationAction,
} from "@/features/community/schema";

type Props = {
  submissionId: string;
  proposal: { artist: string; title: string; version: string | null };
  siblings: { id: string; label: string }[];
};

export function ModerationForm({ submissionId, proposal, siblings }: Props) {
  const id = useId();
  const [state, action, pending] = useActionState<ModerationState, FormData>(moderateAction, null);
  const [choice, setChoice] = useState<ModerationAction>("accept");
  const f = (name: string) => `${id}-${name}`;

  if (state?.ok) {
    return (
      <p role="status" className="mt-4 rounded-md border border-primary/40 p-4">
        {state.message}
      </p>
    );
  }

  return (
    <form action={action} className="mt-4 max-w-3xl space-y-5">
      <input type="hidden" name="submissionId" value={submissionId} />
      <fieldset>
        <legend className="text-sm font-semibold">Decision</legend>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
          {MODERATION_ACTIONS.filter((a) => a !== "duplicate" || siblings.length > 0).map(
            (value) => (
              <label key={value} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="action"
                  value={value}
                  checked={choice === value}
                  onChange={() => setChoice(value)}
                  className="size-4 accent-[var(--primary)]"
                />
                {moderationActionLabels[value]}
              </label>
            ),
          )}
        </div>
      </fieldset>

      {choice === "accept" ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-2">
            <label htmlFor={f("artist")} className="text-sm font-semibold">
              Artist
            </label>
            <Input id={f("artist")} name="artist" defaultValue={proposal.artist} maxLength={300} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={f("title")} className="text-sm font-semibold">
              Title
            </label>
            <Input id={f("title")} name="title" defaultValue={proposal.title} maxLength={300} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={f("version")} className="text-sm font-semibold">
              Version
            </label>
            <Input
              id={f("version")}
              name="version"
              defaultValue={proposal.version ?? ""}
              maxLength={200}
            />
          </div>
          <FormMessage className="sm:col-span-3">
            Accepting writes this track into the tracklist as verified and links it to its track
            page. It is not marked as officially confirmed.
          </FormMessage>
        </div>
      ) : null}

      {choice === "duplicate" ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={f("duplicate")} className="text-sm font-semibold">
            Duplicate of
          </label>
          <select
            id={f("duplicate")}
            name="duplicateOfId"
            className="h-10 rounded-md border border-input bg-card px-3 text-sm"
          >
            {siblings.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <label htmlFor={f("note")} className="text-sm font-semibold">
          Note to the submitter
          {choice === "reject" || choice === "ask_evidence" ? "" : " (optional)"}
        </label>
        <Textarea id={f("note")} name="note" rows={3} maxLength={1000} />
      </div>
      {state && !state.ok ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <Button type="submit" disabled={pending}>
        Save decision
      </Button>
    </form>
  );
}
