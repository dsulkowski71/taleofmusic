"use client";

import { useActionState, useId, useState } from "react";
import { reportAction, type FormState } from "@/app/account/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { REPORT_REASONS, reportReasonLabels } from "@/features/community/report-schema";

/** Notice-and-action form: anyone can report a page; no account needed. */
export function ReportForm({ initialPage }: { initialPage?: string }) {
  const id = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(reportAction, null);
  const [reason, setReason] = useState<(typeof REPORT_REASONS)[number]>("wrong_information");
  const f = (name: string) => `${id}-${name}`;
  const errorFor = (field: string) =>
    state && !state.ok && state.field === field ? state.message : null;

  if (state?.ok) {
    return (
      <p role="status" className="mt-8 max-w-2xl rounded-md border border-primary/40 p-4">
        {state.message}
      </p>
    );
  }

  return (
    <form action={action} className="mt-8 max-w-2xl space-y-5" noValidate>
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={f("website")}>Leave this empty</label>
        <input id={f("website")} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={f("reason")} className="text-sm font-semibold">
          What is the problem?
        </label>
        <select
          id={f("reason")}
          name="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value as typeof reason)}
          className="h-10 rounded-md border border-input bg-card px-3 text-sm"
        >
          {REPORT_REASONS.map((value) => (
            <option key={value} value={value}>
              {reportReasonLabels[value]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={f("page")} className="text-sm font-semibold">
          Page address
        </label>
        <Input
          id={f("page")}
          name="page"
          defaultValue={initialPage}
          placeholder="https://taleofmusic.com/sets/…"
          maxLength={2048}
        />
        {errorFor("page") ? <FormMessage tone="error">{errorFor("page")}</FormMessage> : null}
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={f("details")} className="text-sm font-semibold">
          Details
        </label>
        <Textarea id={f("details")} name="details" rows={6} maxLength={4000} />
        <FormMessage>
          {reason === "copyright"
            ? "Say which work is affected, who holds the rights and what should be removed."
            : "Say what is wrong and, if you can, what is right."}
        </FormMessage>
        {errorFor("details") ? <FormMessage tone="error">{errorFor("details")}</FormMessage> : null}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor={f("name")} className="text-sm font-semibold">
            Your name (optional)
          </label>
          <Input id={f("name")} name="name" maxLength={120} autoComplete="name" />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={f("email")} className="text-sm font-semibold">
            Email for a reply (optional)
          </label>
          <Input id={f("email")} name="email" type="email" maxLength={254} autoComplete="email" />
          {errorFor("email") ? <FormMessage tone="error">{errorFor("email")}</FormMessage> : null}
        </div>
      </div>
      {reason === "copyright" ? (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="goodFaith"
            value="yes"
            className="mt-0.5 size-4 accent-[var(--primary)]"
          />
          I hold the rights concerned or act on behalf of the rights holder, and the information in
          this notice is accurate to the best of my knowledge.
        </label>
      ) : null}
      {errorFor("goodFaith") ? (
        <FormMessage tone="error">{errorFor("goodFaith")}</FormMessage>
      ) : null}
      {state && !state.ok && !state.field ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      <Button type="submit" disabled={pending}>
        Send report
      </Button>
    </form>
  );
}
