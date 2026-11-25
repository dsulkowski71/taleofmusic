"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { addEntityAliasAction, removeEntityAliasAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import type { EntityKind } from "@/features/admin/entity-config";
import { ConfirmButton } from "@/features/catalog-admin/components/confirm-button";

type AliasEditorProps = {
  kind: Exclude<EntityKind, "edition">;
  entityId: string;
  aliases: { id: string; name: string }[];
};

/** Alternative names of one record. A name used by another record is refused (merge instead). */
export function AliasEditor({ kind, entityId, aliases }: AliasEditorProps) {
  const id = useId();
  const router = useRouter();
  const [value, setValue] = useState("");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "hint" | "error"; text: string } | null>(null);

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await addEntityAliasAction(kind, entityId, value);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.message ?? "The alias couldn't be added." });
        return;
      }
      setMessage({ tone: "hint", text: `Alias “${value.trim()}” added.` });
      setValue("");
      router.refresh();
    });
  };

  const onRemove = (aliasId: string, name: string) => {
    startTransition(async () => {
      const result = await removeEntityAliasAction(kind, entityId, aliasId);
      setMessage(
        result.ok
          ? { tone: "hint", text: `Alias “${name}” removed.` }
          : { tone: "error", text: result.message ?? "The alias couldn't be removed." },
      );
      router.refresh();
    });
  };

  return (
    <div className="max-w-2xl">
      {aliases.length === 0 ? (
        <p className="text-sm text-muted-foreground">No aliases yet.</p>
      ) : (
        <ul aria-label="Aliases" className="flex flex-wrap gap-2">
          {aliases.map((alias) => (
            <li
              key={alias.id}
              className="inline-flex items-center gap-1 rounded-md border border-border py-1 pr-1 pl-3 text-sm"
            >
              {alias.name}
              <ConfirmButton
                label={<X aria-hidden="true" />}
                ariaLabel={`Remove alias ${alias.name}`}
                size="icon"
                variant="ghost"
                question={`Remove “${alias.name}”?`}
                confirmLabel="Remove"
                disabled={pending}
                onConfirm={() => onRemove(alias.id, alias.name)}
              />
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={onSubmit} className="mt-4">
        <label htmlFor={id} className="text-sm font-semibold">
          Add an alias
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <Input
            id={id}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-describedby={`${id}-message`}
            aria-invalid={message?.tone === "error" ? true : undefined}
            autoComplete="off"
            maxLength={200}
          />
          <Button type="submit" variant="outline" disabled={pending || !value.trim()}>
            Add alias
          </Button>
        </div>
        <FormMessage id={`${id}-message`} tone={message?.tone ?? "hint"} className="mt-2">
          {message?.text ??
            "Another name the record uses or used. Search and matching will find it under this name too."}
        </FormMessage>
      </form>
    </div>
  );
}
