"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, ListOrdered, Plus, Trash2 } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { useFieldArray, useForm, type FieldError } from "react-hook-form";
import { GENRES } from "@/features/genres/genres";
import { saveSetAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { PLAY_STYLES, playStyleLabels } from "@/features/dj-sets/play-styles";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { OccasionFields } from "@/features/set-editor/components/occasion-fields";
import { PasteTracklist } from "@/features/set-editor/components/paste-tracklist";
import {
  emptyOccasion,
  MAX_ENTRIES,
  setFormSchema,
  type EditorEntry,
  type EditorSource,
  type SetFormValues,
} from "@/features/set-editor/schema";
import { parseTimestamp } from "@/features/set-editor/timestamps";
import { cn } from "@/lib/utils";

type SetEditorProps = {
  initialValues: SetFormValues;
  /** Existing set id (edit) — or a source from an import (new set). */
  setId?: string;
  source?: EditorSource;
};

export const emptyEntry: EditorEntry = {
  timestamp: "",
  artist: "",
  title: "",
  version: "",
  isId: false,
  verified: false,
  confirmed: false,
  playStyle: "standard",
  withPrevious: false,
  raw: "",
};

function Field({
  label,
  error,
  hint,
  children,
  id,
}: {
  label: string;
  error?: FieldError;
  hint?: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children}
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
 * Tracklist editor: add, remove, edit and reorder rows (artist, title, version, timestamp).
 * Everything here is saved as a proposal; nothing is marked as a confirmed track.
 */
export function SetEditor({ initialValues, setId, source }: SetEditorProps) {
  const router = useRouter();
  const baseId = useId();
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const form = useForm<SetFormValues>({
    resolver: zodResolver(setFormSchema),
    defaultValues: {
      ...initialValues,
      occasion: initialValues.occasion ?? emptyOccasion,
      genres: initialValues.genres ?? [],
    },
    mode: "onBlur",
  });
  const { fields, append, remove, move, replace } = useFieldArray({
    control: form.control,
    name: "entries",
  });
  const errors = form.formState.errors;

  const sortByTime = () => {
    const entries = form.getValues("entries");
    const sorted = entries
      .map((entry, index) => ({ entry, index, seconds: parseTimestamp(entry.timestamp) }))
      .sort((a, b) => {
        if (a.seconds === null && b.seconds === null) return a.index - b.index;
        if (a.seconds === null) return 1;
        if (b.seconds === null) return -1;
        return a.seconds - b.seconds || a.index - b.index;
      })
      .map(({ entry }) => entry);
    replace(sorted);
  };

  const onSubmit = form.handleSubmit((values) => {
    setStatus(null);
    startTransition(async () => {
      const result = await saveSetAction({ setId, source, form: values });
      if (!result.ok) {
        setStatus({ tone: "error", text: result.message });
        if (result.existingSetId) router.push(`/admin/sets/${result.existingSetId}` as Route);
        return;
      }
      const notes = [
        result.createdTracks > 0 ? `${result.createdTracks} new track page(s) created.` : null,
        result.createdOccasions > 0
          ? `${result.createdOccasions} new festival, event or venue record(s) created.`
          : null,
        result.artistsToReview + result.tracksToReview + result.occasionsToReview > 0
          ? `${result.artistsToReview + result.tracksToReview + result.occasionsToReview} name(s) look similar to existing records and wait in Review.`
          : null,
      ].filter(Boolean);
      setStatus({ tone: "success", text: ["Saved.", ...notes].join(" ") });
      if (!setId) router.push(`/admin/sets/${result.setId}` as Route);
      else router.refresh();
    });
  });

  const fieldId = (name: string) => `${baseId}-${name}`;

  return (
    <form onSubmit={onSubmit} noValidate className="mt-10 space-y-10" aria-busy={pending}>
      <section aria-labelledby={fieldId("details")} className="grid gap-6 md:grid-cols-2">
        <h2 id={fieldId("details")} className="text-lg font-bold md:col-span-2">
          Set details
        </h2>
        <div className="md:col-span-2">
          <Field
            id={fieldId("title")}
            label="Public name"
            error={errors.displayTitle}
            hint="Shown on the site, e.g. “Artist – Event Venue City”. Not copied from the platform title."
          >
            <Input
              id={fieldId("title")}
              aria-invalid={errors.displayTitle ? true : undefined}
              aria-describedby={`${fieldId("title")}-message`}
              {...form.register("displayTitle")}
            />
          </Field>
        </div>
        <Field
          id={fieldId("performers")}
          label="Performers"
          error={errors.performers}
          hint="Separate several names with commas or “b2b”."
        >
          <Input
            id={fieldId("performers")}
            aria-invalid={errors.performers ? true : undefined}
            aria-describedby={`${fieldId("performers")}-message`}
            {...form.register("performers")}
          />
        </Field>
        <Field
          id={fieldId("date")}
          label="Date (optional)"
          error={errors.performedOn}
          hint="Only when the performance date is confirmed."
        >
          <Input
            id={fieldId("date")}
            type="date"
            aria-invalid={errors.performedOn ? true : undefined}
            aria-describedby={`${fieldId("date")}-message`}
            {...form.register("performedOn")}
          />
        </Field>
      </section>

      <fieldset className="space-y-3">
        <legend className="text-lg font-bold">Genres</legend>
        <p className="text-sm text-muted-foreground">
          Up to three. Artists and tracks take their genres from their sets.
        </p>
        <div className="flex flex-wrap gap-2">
          {GENRES.map((genre) => (
            <label
              key={genre.slug}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-input px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
            >
              <input
                type="checkbox"
                value={genre.slug}
                className="sr-only"
                {...form.register("genres")}
              />
              {genre.name}
            </label>
          ))}
        </div>
        {errors.genres ? (
          <FormMessage tone="error">{(errors.genres as FieldError).message}</FormMessage>
        ) : null}
      </fieldset>

      <OccasionFields form={form} idPrefix={baseId} />

      <section aria-labelledby={fieldId("tracklist")}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id={fieldId("tracklist")} className="text-lg font-bold">
              Tracklist{" "}
              <span className="tabular font-normal text-muted-foreground">({fields.length})</span>
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Rows are saved as proposals. Tick “Verified track” only when you are sure of the
              artist and title — verified rows get their own track page. Mark unknown tracks as ID.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={sortByTime}
            disabled={fields.length < 2}
          >
            <ListOrdered aria-hidden="true" /> Sort by time
          </Button>
        </div>

        <PasteTracklist
          currentCount={fields.length}
          onApply={(entries, mode) => (mode === "replace" ? replace(entries) : append(entries))}
        />

        {errors.entries?.message || errors.entries?.root?.message ? (
          <FormMessage tone="error" className="mt-3">
            {errors.entries.message ?? errors.entries.root?.message}
          </FormMessage>
        ) : null}

        <ol className="mt-6 space-y-3">
          {fields.map((field, index) => {
            const rowErrors = errors.entries?.[index];
            const n = index + 1;
            const raw = form.getValues(`entries.${index}.raw`);
            return (
              <li
                key={field.id}
                className="rounded-lg border border-border bg-card p-4"
                aria-label={`Track ${n}`}
              >
                <div className="grid gap-3 sm:grid-cols-[6rem_1fr_1fr_1fr]">
                  <div>
                    <label
                      htmlFor={fieldId(`t${field.id}`)}
                      className="text-xs text-muted-foreground"
                    >
                      Time <span className="sr-only">for track {n}</span>
                    </label>
                    <Input
                      id={fieldId(`t${field.id}`)}
                      placeholder="0:00"
                      inputMode="numeric"
                      className="tabular mt-1"
                      aria-invalid={rowErrors?.timestamp ? true : undefined}
                      {...form.register(`entries.${index}.timestamp`)}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={fieldId(`a${field.id}`)}
                      className="text-xs text-muted-foreground"
                    >
                      Artist <span className="sr-only">of track {n}</span>
                    </label>
                    <Input
                      id={fieldId(`a${field.id}`)}
                      className="mt-1"
                      aria-invalid={rowErrors?.artist ? true : undefined}
                      {...form.register(`entries.${index}.artist`)}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={fieldId(`n${field.id}`)}
                      className="text-xs text-muted-foreground"
                    >
                      Title <span className="sr-only">of track {n}</span>
                    </label>
                    <Input
                      id={fieldId(`n${field.id}`)}
                      className="mt-1"
                      aria-invalid={rowErrors?.title ? true : undefined}
                      {...form.register(`entries.${index}.title`)}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={fieldId(`v${field.id}`)}
                      className="text-xs text-muted-foreground"
                    >
                      Version <span className="sr-only">of track {n}</span>
                    </label>
                    <Input
                      id={fieldId(`v${field.id}`)}
                      className="mt-1"
                      placeholder="e.g. Extended Mix"
                      {...form.register(`entries.${index}.version`)}
                    />
                  </div>
                </div>

                {rowErrors ? (
                  <FormMessage tone="error" className="mt-2">
                    {rowErrors.timestamp?.message ??
                      rowErrors.artist?.message ??
                      rowErrors.title?.message ??
                      rowErrors.confirmed?.message ??
                      rowErrors.withPrevious?.message}
                  </FormMessage>
                ) : null}
                {raw ? (
                  <p className="mt-2 text-xs break-words text-muted-foreground">
                    Found in source: {raw}
                  </p>
                ) : null}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <div className="mr-auto flex flex-wrap items-center gap-x-5 gap-y-2">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--primary)]"
                        {...form.register(`entries.${index}.isId`)}
                      />
                      Unidentified (ID)
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--primary)]"
                        {...form.register(`entries.${index}.verified`)}
                      />
                      Verified track
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--primary)]"
                        {...form.register(`entries.${index}.confirmed`)}
                      />
                      Officially confirmed
                    </label>
                    {index > 0 ? (
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="size-4 accent-[var(--primary)]"
                          {...form.register(`entries.${index}.withPrevious`)}
                        />
                        Played with the previous track (w/)
                      </label>
                    ) : null}
                    <label className="flex items-center gap-2 text-sm">
                      <span>Played as</span>
                      <select
                        className="h-8 rounded-md border border-input bg-card px-2 text-sm"
                        {...form.register(`entries.${index}.playStyle`)}
                      >
                        {PLAY_STYLES.map((style) => (
                          <option key={style} value={style}>
                            {playStyleLabels[style]}
                          </option>
                        ))}
                      </select>
                      <span className="sr-only">(track {n})</span>
                    </label>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Move track ${n} up`}
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                  >
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Move track ${n} down`}
                    disabled={index === fields.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    <ArrowDown aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove track ${n}`}
                    onClick={() => remove(index)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>

        <Button
          type="button"
          variant="outline"
          className="mt-4"
          disabled={fields.length >= MAX_ENTRIES}
          onClick={() => append({ ...emptyEntry })}
        >
          <Plus aria-hidden="true" /> Add track
        </Button>
      </section>

      <div className="flex flex-wrap items-center gap-4 border-t border-border pt-6">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving…" : "Save draft"}
        </Button>
        <p
          role={status?.tone === "error" ? "alert" : "status"}
          className={cn(
            "text-sm",
            status?.tone === "error" ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {status?.text}
        </p>
      </div>
    </form>
  );
}
