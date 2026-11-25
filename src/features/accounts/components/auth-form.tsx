"use client";

import Link from "next/link";
import { useActionState, useId } from "react";
import { signInAction, signUpAction, type FormState } from "@/app/account/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { MIN_PASSWORD_LENGTH } from "@/features/accounts/schema";

type AuthFormProps = { mode: "sign-in" | "sign-up"; next?: string };

/** Sign-in and sign-up. Works without JavaScript (plain form post to a server action). */
export function AuthForm({ mode, next }: AuthFormProps) {
  const id = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(
    mode === "sign-in" ? signInAction : signUpAction,
    null,
  );
  const errorFor = (field: string) =>
    state && !state.ok && state.field === field ? state.message : null;
  const field = (name: string) => `${id}-${name}`;

  return (
    <form action={action} className="mt-8 max-w-md space-y-5" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {/* Spam trap: hidden from people, often filled in by bots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={field("website")}>Leave this empty</label>
        <input id={field("website")} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {mode === "sign-up" ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={field("displayName")} className="text-sm font-semibold">
            Name shown with your suggestions
          </label>
          <Input
            id={field("displayName")}
            name="displayName"
            autoComplete="nickname"
            required
            maxLength={40}
            aria-invalid={errorFor("displayName") ? true : undefined}
          />
          {errorFor("displayName") ? (
            <FormMessage tone="error">{errorFor("displayName")}</FormMessage>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <label htmlFor={field("email")} className="text-sm font-semibold">
          Email
        </label>
        <Input
          id={field("email")}
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          aria-invalid={errorFor("email") ? true : undefined}
        />
        {errorFor("email") ? <FormMessage tone="error">{errorFor("email")}</FormMessage> : null}
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={field("password")} className="text-sm font-semibold">
          Password
        </label>
        <Input
          id={field("password")}
          name="password"
          type="password"
          autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
          required
          minLength={mode === "sign-up" ? MIN_PASSWORD_LENGTH : undefined}
          maxLength={200}
          aria-invalid={errorFor("password") ? true : undefined}
        />
        {errorFor("password") ? (
          <FormMessage tone="error">{errorFor("password")}</FormMessage>
        ) : mode === "sign-up" ? (
          <FormMessage>At least {MIN_PASSWORD_LENGTH} characters.</FormMessage>
        ) : null}
      </div>
      {state && !state.ok && !state.field ? (
        <FormMessage tone="error" role="alert">
          {state.message}
        </FormMessage>
      ) : null}
      {mode === "sign-up" ? (
        <p className="text-sm text-muted-foreground">
          By creating an account you accept the{" "}
          <Link href="/terms" className="text-primary hover:underline">
            terms
          </Link>{" "}
          and confirm you are at least 16. How we handle your data:{" "}
          <Link href="/privacy" className="text-primary hover:underline">
            privacy policy
          </Link>
          .
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending}>
        {mode === "sign-in" ? "Sign in" : "Create account"}
      </Button>
      <p className="text-sm text-muted-foreground">
        {mode === "sign-in" ? (
          <>
            New here?{" "}
            <Link
              href={`/sign-up${next ? `?next=${encodeURIComponent(next)}` : ""}` as never}
              className="font-semibold text-primary hover:underline"
            >
              Create an account
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link
              href={`/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}` as never}
              className="font-semibold text-primary hover:underline"
            >
              Sign in
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
