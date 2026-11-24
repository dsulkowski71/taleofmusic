"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Link2, Search } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useId } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { looksLikeUrl, parseSetUrl, setPlatforms } from "@/features/dj-sets/platforms";
import {
  omniboxSchema,
  resolveOmniboxIntent,
  type OmniboxValues,
} from "@/features/search/omnibox-schema";
import { cn } from "@/lib/utils";

type OmniboxProps = {
  /** Accessible name of the input. */
  label?: string;
  defaultValue?: string;
  size?: "default" | "large";
  autoFocus?: boolean;
  className?: string;
};

const DEFAULT_HINT =
  "Search artists, sets and tracks — or paste a YouTube, SoundCloud or Mixcloud link to add a set.";

/**
 * The portal's main action: search the catalogue or add a DJ set from a link.
 * Works without JavaScript too: the form then submits a plain GET to /search.
 */
export function Omnibox({
  label = "Search or paste a link",
  defaultValue = "",
  size = "default",
  autoFocus = false,
  className,
}: OmniboxProps) {
  const router = useRouter();
  const inputId = useId();
  const messageId = useId();

  const form = useForm<OmniboxValues>({
    resolver: zodResolver(omniboxSchema),
    defaultValues: { q: defaultValue },
    mode: "onSubmit",
    reValidateMode: "onChange",
  });

  const value = useWatch({ control: form.control, name: "q" }) ?? "";
  const isLink = looksLikeUrl(value);
  const detected = isLink ? parseSetUrl(value) : null;
  const error = form.formState.errors.q?.message;

  const hint = detected?.ok
    ? `${setPlatforms[detected.platform].name} link — press Enter to add this set.`
    : DEFAULT_HINT;

  const onSubmit = form.handleSubmit(({ q }) => {
    const intent = resolveOmniboxIntent(q);
    const target =
      intent.kind === "add-set"
        ? `/sets/new?url=${encodeURIComponent(intent.url)}`
        : `/search?q=${encodeURIComponent(intent.query)}`;
    router.push(target as Route);
  });

  const large = size === "large";

  return (
    <form
      action="/search"
      method="get"
      role="search"
      noValidate
      onSubmit={onSubmit}
      className={cn("w-full", className)}
    >
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          {isLink ? (
            <Link2
              className={cn(
                "pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-primary",
                large ? "size-6" : "size-5",
              )}
              aria-hidden="true"
            />
          ) : (
            <Search
              className={cn(
                "pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground",
                large ? "size-6" : "size-5",
              )}
              aria-hidden="true"
            />
          )}
          <Input
            id={inputId}
            type="text"
            inputMode="search"
            autoComplete="off"
            spellCheck={false}
            autoFocus={autoFocus}
            placeholder="Artist, set, track — or a link"
            aria-invalid={error ? true : undefined}
            aria-describedby={messageId}
            className={cn(
              "border-2 pl-12 focus-visible:border-primary",
              large ? "h-14 text-lg md:text-lg" : "h-12",
            )}
            {...form.register("q")}
          />
        </div>
        <Button type="submit" size="lg" className={cn(large ? "h-14 px-8 text-lg" : "h-12")}>
          {isLink ? "Add this set" : "Search"}
        </Button>
      </div>
      <div className="mt-3 min-h-5">
        {error ? (
          <FormMessage id={messageId} tone="error">
            {error}
          </FormMessage>
        ) : (
          <FormMessage id={messageId} aria-live="polite">
            {hint}
          </FormMessage>
        )}
      </div>
    </form>
  );
}
