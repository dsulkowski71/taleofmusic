"use client";

import { Info } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { previewImportAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { setPlatforms } from "@/features/dj-sets/platforms";
import { SetEditor } from "@/features/set-editor/components/set-editor";
import type { EditorSource, SetFormValues } from "@/features/set-editor/schema";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import type { ImportPreview } from "@/server/import/import-service";

function toEditor(preview: ImportPreview): { source: EditorSource; form: SetFormValues } {
  const { platformTracklist: _ignored, ...source } = preview.source;
  return {
    source,
    form: {
      displayTitle: "",
      performers: "",
      performedOn: "",
      entries: preview.proposals.map((proposal) => ({
        timestamp: proposal.startSeconds === null ? "" : formatTimestamp(proposal.startSeconds),
        artist: proposal.artist ?? "",
        title: proposal.title ?? "",
        version: proposal.version ?? "",
        isId: proposal.identification === "unidentified",
        raw: proposal.raw.slice(0, 300),
      })),
    },
  };
}

const originLabels: Record<ImportPreview["proposalOrigin"], string> = {
  platform_tracklist: "the platform's own tracklist",
  description: "the description",
  none: "",
};

/** Step 1: paste a link → step 2: check and correct the suggestions in the editor. */
export function NewSetFlow() {
  const inputId = useId();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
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
        <Input
          id={inputId}
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${inputId}-message`}
          className="h-12"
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
            Nothing is saved until you press “Save draft”.
          </FormMessage>
        )}
      </div>
    </form>
  );
}
