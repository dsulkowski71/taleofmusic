"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { removeSetAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";

/** Takes a set off the site. The editor types the set's name to confirm. */
export function RemoveSet({ setId, title }: { setId: string; title: string }) {
  const id = useId();
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="max-w-xl space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await removeSetAction(setId, value);
          if (!result.ok) {
            setError(result.message ?? "Couldn't remove the set.");
            return;
          }
          router.push("/admin/sets");
        });
      }}
    >
      <label htmlFor={id} className="text-sm font-semibold">
        Type the set&apos;s public name to confirm: <span className="font-normal">{title}</span>
      </label>
      <Input id={id} value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" />
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      <Button
        type="submit"
        variant="destructive"
        disabled={pending || value.trim() !== title.trim()}
      >
        Remove from the site
      </Button>
    </form>
  );
}
