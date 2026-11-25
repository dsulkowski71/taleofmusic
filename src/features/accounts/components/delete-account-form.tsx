"use client";

import { useActionState, useId } from "react";
import { deleteAccountAction, type FormState } from "@/app/account/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";

export function DeleteAccountForm() {
  const id = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(deleteAccountAction, null);
  const errorFor = (field: string) =>
    state && !state.ok && state.field === field ? state.message : null;
  return (
    <form action={action} className="mt-4 max-w-md space-y-4">
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-password`} className="text-sm font-semibold">
          Your password
        </label>
        <Input
          id={`${id}-password`}
          name="password"
          type="password"
          autoComplete="current-password"
        />
        {errorFor("password") ? (
          <FormMessage tone="error">{errorFor("password")}</FormMessage>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-confirm`} className="text-sm font-semibold">
          Type DELETE to confirm
        </label>
        <Input id={`${id}-confirm`} name="confirm" autoComplete="off" />
        {errorFor("confirm") ? <FormMessage tone="error">{errorFor("confirm")}</FormMessage> : null}
      </div>
      {state && !state.ok && !state.field ? (
        <FormMessage tone="error">{state.message}</FormMessage>
      ) : null}
      <Button type="submit" variant="destructive" disabled={pending}>
        Delete my account
      </Button>
    </form>
  );
}
