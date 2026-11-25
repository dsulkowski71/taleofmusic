"use client";

import type { FieldError, UseFormReturn } from "react-hook-form";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import type { SetFormValues } from "@/features/set-editor/schema";

type OccasionFieldsProps = {
  form: UseFormReturn<SetFormValues>;
  idPrefix: string;
};

const kinds = [
  { value: "none", label: "Not linked", hint: "e.g. a radio show or studio mix" },
  { value: "festival", label: "Festival", hint: "one edition of a festival" },
  { value: "event", label: "Event", hint: "a club night, concert or one-off show" },
] as const;

function TextField({
  id,
  label,
  hint,
  error,
  form,
  name,
  ...inputProps
}: {
  id: string;
  label: string;
  hint?: string;
  error?: FieldError;
  form: UseFormReturn<SetFormValues>;
  name: `occasion.${"festival" | "editionYear" | "editionLabel" | "event" | "stage" | "venue" | "city" | "country"}`;
} & Omit<React.ComponentProps<"input">, "name" | "form" | "id">) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${id}-message` : undefined}
        {...inputProps}
        {...form.register(name)}
      />
      {error?.message ? (
        <FormMessage id={`${id}-message`} tone="error">
          {error.message}
        </FormMessage>
      ) : hint ? (
        <FormMessage id={`${id}-message`}>{hint}</FormMessage>
      ) : null}
    </div>
  );
}

/**
 * Where the set was played. Only what the editor knows: empty fields stay empty, and names
 * that look like an existing festival, event or venue go to Review instead of being merged.
 */
export function OccasionFields({ form, idPrefix }: OccasionFieldsProps) {
  const kind = form.watch("occasion.kind") ?? "none";
  const errors = form.formState.errors.occasion;
  const id = (name: string) => `${idPrefix}-occasion-${name}`;

  return (
    <section aria-labelledby={id("heading")} className="space-y-6">
      <div>
        <h2 id={id("heading")} className="text-lg font-bold">
          Where it was played
        </h2>
        <p className="mt-1 max-w-[65ch] text-sm text-muted-foreground">
          Fill in only what you know for sure. Festival, event and venue pages are created from
          published sets; similar names wait in Review instead of being merged.
        </p>
      </div>

      <fieldset>
        <legend className="text-sm font-semibold">Played at</legend>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
          {kinds.map((option) => (
            <label key={option.value} className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                value={option.value}
                className="mt-0.5 size-4 accent-[var(--primary)]"
                {...form.register("occasion.kind")}
              />
              <span>
                <span className="font-medium">{option.label}</span>
                <span className="block text-xs text-muted-foreground">{option.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "festival" ? (
        <div className="grid gap-6 md:grid-cols-[2fr_1fr_1fr]">
          <TextField
            form={form}
            name="occasion.festival"
            id={id("festival")}
            label="Festival"
            error={errors?.festival}
            hint="The festival's name without the year, e.g. Tomorrowland."
            autoComplete="off"
          />
          <TextField
            form={form}
            name="occasion.editionYear"
            id={id("year")}
            label="Year"
            error={errors?.editionYear}
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
          />
          <TextField
            form={form}
            name="occasion.editionLabel"
            id={id("label")}
            label="Edition (optional)"
            error={errors?.editionLabel}
            hint="Only for several editions a year, e.g. Weekend 2."
            autoComplete="off"
          />
        </div>
      ) : null}

      {kind === "event" ? (
        <TextField
          form={form}
          name="occasion.event"
          id={id("event")}
          label="Event"
          error={errors?.event}
          hint="The event's own name, e.g. AME Club Brazil. Its date is the set's date."
          autoComplete="off"
        />
      ) : null}

      {kind !== "none" ? (
        <TextField
          form={form}
          name="occasion.stage"
          id={id("stage")}
          label="Stage (optional)"
          error={errors?.stage}
          autoComplete="off"
        />
      ) : null}

      <div className="grid gap-6 md:grid-cols-[2fr_2fr_1fr]">
        <TextField
          form={form}
          name="occasion.venue"
          id={id("venue")}
          label="Venue (optional)"
          error={errors?.venue}
          autoComplete="off"
        />
        <TextField
          form={form}
          name="occasion.city"
          id={id("city")}
          label="City (optional)"
          error={errors?.city}
          autoComplete="off"
        />
        <TextField
          form={form}
          name="occasion.country"
          id={id("country")}
          label="Country code"
          error={errors?.country}
          hint="Two letters, e.g. NL."
          maxLength={2}
          autoComplete="off"
        />
      </div>
    </section>
  );
}
