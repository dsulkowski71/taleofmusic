"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { changeSlugAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";

/** Changes the page address. The old address keeps redirecting (301) to the new one. */
export function SlugForm({ setId, slug }: { setId: string; slug: string }) {
  const id = useId();
  const router = useRouter();
  const [value, setValue] = useState(slug);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "hint" | "error"; text: string } | null>(null);

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await changeSlugAction(setId, value);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.message });
        return;
      }
      setMessage({
        tone: "hint",
        text: `Address saved. /sets/${slug} now redirects to /sets/${result.slug}.`,
      });
      router.refresh();
    });
  };

  return (
    <form onSubmit={onSubmit} className="max-w-2xl">
      <label htmlFor={id} className="text-sm font-semibold">
        Page address
      </label>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
        <span className="text-sm text-muted-foreground">/sets/</span>
        <Input
          id={id}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-describedby={`${id}-message`}
          aria-invalid={message?.tone === "error" ? true : undefined}
          spellCheck={false}
          autoComplete="off"
        />
        <Button type="submit" variant="outline" disabled={pending || value === slug}>
          Save address
        </Button>
      </div>
      <FormMessage id={`${id}-message`} tone={message?.tone ?? "hint"} className="mt-2">
        {message?.text ?? "Change it only when needed — the old address will redirect here."}
      </FormMessage>
    </form>
  );
}
