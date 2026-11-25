"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { updateEntityAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import {
  diffFields,
  entityConfig,
  type EntityKind,
  type FieldChange,
} from "@/features/admin/entity-config";

/** Edit form with a "review changes" step: nothing is saved before the changes are shown. */
export function EntityEditForm({
  kind,
  entityId,
  values,
}: {
  kind: EntityKind;
  entityId: string;
  values: Record<string, string>;
}) {
  const id = useId();
  const router = useRouter();
  const config = entityConfig[kind];
  const [draft, setDraft] = useState(values);
  const [review, setReview] = useState<FieldChange[] | null>(null);
  const [message, setMessage] = useState<{
    tone: "hint" | "error";
    text: string;
    field?: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const onPreview = (event: React.FormEvent) => {
    event.preventDefault();
    const changes = diffFields(kind, values, draft);
    if (changes.length === 0) {
      setMessage({ tone: "hint", text: "Nothing changed." });
      return;
    }
    const check = config.schema.safeParse(draft);
    if (!check.success) {
      const issue = check.error.issues[0];
      setMessage({
        tone: "error",
        text: issue?.message ?? "Check the form.",
        field: String(issue?.path[0] ?? ""),
      });
      return;
    }
    setMessage(null);
    setReview(changes);
  };

  const onSave = () =>
    startTransition(async () => {
      const result = await updateEntityAction(kind, entityId, draft);
      setReview(null);
      setMessage(
        result.ok
          ? { tone: "hint", text: result.message ?? "Changes saved." }
          : { tone: "error", text: result.message ?? "Couldn't save.", field: result.field },
      );
      if (result.ok) router.refresh();
    });

  if (review) {
    return (
      <section
        aria-labelledby={`${id}-review`}
        className="max-w-2xl rounded-lg border border-primary/50 p-5"
      >
        <h3 id={`${id}-review`} className="font-bold">
          Review changes
        </h3>
        <ul className="mt-3 space-y-2 text-sm">
          {review.map((change) => (
            <li key={change.field}>
              <span className="font-semibold">{change.label}:</span>{" "}
              <del className="text-muted-foreground">{change.from || "—"}</del> →{" "}
              <ins className="no-underline">{change.to || "—"}</ins>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex gap-3">
          <Button type="button" onClick={onSave} disabled={pending}>
            Save changes
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setReview(null)}
            disabled={pending}
          >
            Back to editing
          </Button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={onPreview} className="max-w-2xl space-y-4" noValidate>
      {config.fields.map((field) => (
        <div key={field.name} className="flex flex-col gap-2">
          <label htmlFor={`${id}-${field.name}`} className="text-sm font-semibold">
            {field.label}
          </label>
          <Input
            id={`${id}-${field.name}`}
            type={field.type === "date" ? "date" : "text"}
            inputMode={field.type === "number" ? "numeric" : undefined}
            value={draft[field.name] ?? ""}
            maxLength={"maxLength" in field ? field.maxLength : undefined}
            onChange={(event) => setDraft((d) => ({ ...d, [field.name]: event.target.value }))}
            aria-invalid={message?.field === field.name ? true : undefined}
          />
          {message?.field === field.name ? (
            <FormMessage tone="error">{message.text}</FormMessage>
          ) : "hint" in field && field.hint ? (
            <FormMessage>{field.hint}</FormMessage>
          ) : null}
        </div>
      ))}
      {message && !message.field ? (
        <FormMessage tone={message.tone}>{message.text}</FormMessage>
      ) : null}
      <Button type="submit">Review changes</Button>
    </form>
  );
}
