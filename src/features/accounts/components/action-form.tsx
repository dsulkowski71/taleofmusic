"use client";

import { useActionState, useId } from "react";
import type { FormState } from "@/app/account/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";

export type ActionField = {
  name: string;
  label: string;
  type?: "text" | "email" | "password" | "checkbox";
  autoComplete?: string;
  defaultValue?: string;
  defaultChecked?: boolean;
  hint?: string;
  maxLength?: number;
};

/**
 * A small server-action form (works without JavaScript): labelled fields, a hidden spam trap,
 * field errors next to the field and one status message.
 */
export function ActionForm({
  action,
  fields,
  hidden = {},
  submitLabel,
  variant = "default",
  resetOnSuccess = false,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  fields: ActionField[];
  hidden?: Record<string, string>;
  submitLabel: string;
  variant?: "default" | "outline" | "destructive";
  resetOnSuccess?: boolean;
}) {
  const id = useId();
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, null);
  const errorFor = (name: string) =>
    state && !state.ok && state.field === name ? state.message : null;

  return (
    <form
      action={formAction}
      className="max-w-md space-y-4"
      key={resetOnSuccess && state?.ok ? "done" : "form"}
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={`${id}-website`}>Leave this empty</label>
        <input id={`${id}-website`} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {fields.map((field) =>
        field.type === "checkbox" ? (
          <label key={field.name} className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name={field.name}
              defaultChecked={field.defaultChecked}
              className="mt-0.5 size-4 accent-[var(--primary)]"
            />
            <span>
              <span className="font-semibold">{field.label}</span>
              {field.hint ? (
                <span className="block text-muted-foreground">{field.hint}</span>
              ) : null}
            </span>
          </label>
        ) : (
          <div key={field.name} className="flex flex-col gap-2">
            <label htmlFor={`${id}-${field.name}`} className="text-sm font-semibold">
              {field.label}
            </label>
            <Input
              id={`${id}-${field.name}`}
              name={field.name}
              type={field.type ?? "text"}
              autoComplete={field.autoComplete}
              defaultValue={field.defaultValue}
              maxLength={field.maxLength ?? 254}
              aria-invalid={errorFor(field.name) ? true : undefined}
            />
            {errorFor(field.name) ? (
              <FormMessage tone="error">{errorFor(field.name)}</FormMessage>
            ) : field.hint ? (
              <FormMessage>{field.hint}</FormMessage>
            ) : null}
          </div>
        ),
      )}
      {state && (state.ok || !state.field) ? (
        <FormMessage tone={state.ok ? "hint" : "error"} role={state.ok ? "status" : undefined}>
          {state.message}
        </FormMessage>
      ) : null}
      <Button type="submit" variant={variant} disabled={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
