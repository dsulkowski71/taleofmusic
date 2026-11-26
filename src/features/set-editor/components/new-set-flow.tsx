"use client";

import { Info } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { previewImportAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Textarea } from "@/components/ui/textarea";
import { setPlatforms } from "@/features/dj-sets/platforms";
import { SetEditor } from "@/features/set-editor/components/set-editor";
import type { EditorSource, SetFormValues } from "@/features/set-editor/schema";
import { proposalsToEntries } from "@/features/set-editor/proposals";
import type { AutofilledPreview } from "@/server/import/autofill";
import type { ImportPreview } from "@/server/import/import-service";

function toEditor(preview: AutofilledPreview): { source: EditorSource; form: SetFormValues } {
  const { platformTracklist: _tracklist, uploaderId: _uploaderId, ...source } = preview.source;
  const { detected } = preview;
  return {
    source,
    form: {
      displayTitle: detected.displayTitle.slice(0, 300),
      performers: detected.performers.slice(0, 1000),
      performedOn: detected.performedOn,
      occasion: detected.occasion,
      genres: detected.genres,
      entries: proposalsToEntries(preview.proposals),
    },
  };
}

const originLabels: Record<ImportPreview["proposalOrigin"], string> = {
  platform_tracklist: "the platform's own tracklist",
  description: "the description",
  comment: "a comment",
  pasted: "the text you pasted",
  none: "",
};

/** Step 1: paste a link → step 2: check and correct the suggestions in the editor. */
export function NewSetFlow() {
  const inputId = useId();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<AutofilledPreview | null>(null);
  const [pending, startTransition] = useTransition();

  const onImport = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const outcome = await previewImportAction(url);
      if (!outcome.ok) {
        setError(outcome.message);
        return;
      }
      setPreview(outcome.preview);
    });
  };

  if (preview) {
    const { source, form } = toEditor(preview);
    return (
      <div className="mt-10">
        <section
          aria-labelledby="import-heading"
          className="rounded-lg border border-border bg-card p-6"
        >
          <h2 id="import-heading" className="text-lg font-bold">
            {setPlatforms[source.platform].name} link
          </h2>
          <p className="mt-2 text-sm break-all text-muted-foreground">{source.canonicalUrl}</p>
          {source.title ? (
            <p className="mt-3 text-sm">
              <span className="text-muted-foreground">Title on the platform:</span> {source.title}
            </p>
          ) : null}
          {source.uploader ? (
            <p className="mt-1 text-sm">
              <span className="text-muted-foreground">Uploaded by:</span> {source.uploader}
            </p>
          ) : null}
          {preview.proposals.length > 0 ? (
            <p className="mt-3 text-sm">
              {preview.proposals.length} tracks suggested from{" "}
              {originLabels[preview.proposalOrigin]}. Check each one — they are not confirmed.
            </p>
          ) : null}
          {preview.detected.found.length > 0 ? (
            <div className="mt-4 rounded-md border border-primary/40 p-4 text-sm">
              <p className="font-semibold">Filled in automatically — check before saving:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                {preview.detected.found.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {preview.notes.length > 0 ? (
            <ul className="mt-4 space-y-1 text-sm text-muted-foreground">
              {preview.notes.map((note) => (
                <li key={note} className="flex gap-2">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {note}
                </li>
              ))}
            </ul>
          ) : null}
          <Button
            type="button"
            variant="link"
            className="mt-2 px-0"
            onClick={() => setPreview(null)}
          >
            Use a different link
          </Button>
        </section>
        <SetEditor initialValues={form} source={source} />
      </div>
    );
  }

  return (
    <form onSubmit={onImport} noValidate className="mt-10 max-w-3xl">
      <label htmlFor={inputId} className="text-sm font-semibold">
        Link to the set
      </label>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row">
        <Textarea
          id={inputId}
          rows={3}
          autoComplete="off"
          placeholder="https://…  — or paste the title, description and tracklist together with the link"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${inputId}-message`}
          className="min-h-12 flex-1"
        />
        <Button type="submit" size="lg" className="h-12" disabled={pending || !url.trim()}>
          {pending ? "Loading…" : "Load details"}
        </Button>
      </div>
      <div className="mt-3 min-h-5">
        {error ? (
          <FormMessage id={`${inputId}-message`} tone="error">
            {error}
          </FormMessage>
        ) : (
          <FormMessage id={`${inputId}-message`}>
            Paste a link — or the whole description with the link and tracklist. Performers,
            festival or event, date, stage and tracks are filled in automatically for you to check.
            Nothing is saved until you press “Save draft”.
          </FormMessage>
        )}
      </div>
    </form>
  );
}
