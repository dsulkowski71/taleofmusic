"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { resetCatalogueAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";

/** Empties the database for a fresh start; needs DELETE typed first. */
export function ResetCatalogue() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="mt-4 space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await resetCatalogueAction(text);
          setMessage({ ok: result.ok, text: result.message ?? (result.ok ? "Done." : "Failed.") });
          if (result.ok) setText("");
          router.refresh();
        });
      }}
    >
      <label htmlFor="reset-confirm" className="block text-sm font-semibold">
        Type DELETE to confirm
      </label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="reset-confirm"
          value={text}
          onChange={(event) => setText(event.target.value)}
          autoComplete="off"
          className="max-w-48"
        />
        <Button type="submit" variant="destructive" disabled={pending || text.trim() !== "DELETE"}>
          {pending ? "Clearing…" : "Clear the database"}
        </Button>
      </div>
      {message ? (
        <FormMessage tone={message.ok ? "hint" : "error"}>{message.text}</FormMessage>
      ) : null}
    </form>
  );
}
