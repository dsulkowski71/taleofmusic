"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  CalendarDays,
  Disc3,
  Link2,
  LoaderCircle,
  MapPin,
  Music,
  Search,
  Tent,
  UserRound,
} from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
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
import { kindLabels } from "@/features/search/query";
import { useSuggestions, type Suggestion } from "@/features/search/components/use-suggestions";
import { cn } from "@/lib/utils";

/** An icon per kind of result, so a mixed list scans at a glance. */
const kindIcons = {
  set: Disc3,
  artist: UserRound,
  track: Music,
  festival: Tent,
  event: CalendarDays,
  venue: MapPin,
} as const;

type OmniboxProps = {
  /** Accessible name of the input. */
  label?: string;
  defaultValue?: string;
  size?: "default" | "large";
  autoFocus?: boolean;
  className?: string;
  /** Show live suggestions while typing (debounced). */
  suggest?: boolean;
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
  suggest = true,
}: OmniboxProps) {
  const router = useRouter();
  const inputId = useId();
  const messageId = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // Results are rendered on the server; the button shows that the next page is on its way.
  const [navigating, startNavigation] = useTransition();
  const go = (href: string) => startNavigation(() => router.push(href as Route));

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
  const suggestions = useSuggestions(value, suggest && !isLink);
  const options: Suggestion[] =
    suggestions.status === "done" ? suggestions.groups.flatMap((group) => group.hits) : [];
  const showList = open && suggestions.status !== "idle";
  const optionId = (index: number) => `${listId}-option-${index}`;

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
      return;
    }
    if (!showList || options.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => (current + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => (current <= 0 ? options.length - 1 : current - 1));
    } else if (event.key === "Enter" && active >= 0) {
      const option = options[active];
      if (option) {
        event.preventDefault();
        setOpen(false);
        go(option.href);
      }
    }
  };

  const hint = detected?.ok
    ? `${setPlatforms[detected.platform].name} link — press Enter to add this set.`
    : DEFAULT_HINT;

  const onSubmit = form.handleSubmit(({ q }) => {
    const intent = resolveOmniboxIntent(q);
    const target =
      intent.kind === "add-set"
        ? `/sets/new?url=${encodeURIComponent(intent.url)}`
        : `/search?q=${encodeURIComponent(intent.query)}`;
    go(target);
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
      <div
        className={cn(
          "flex flex-col gap-3 sm:flex-row",
          // Home page: one dark capsule with the button inside, like a player's search deck.
          large &&
            "flex-row items-center gap-2 rounded-full bg-white p-1.5 pl-1 shadow-[0_18px_50px_-22px_rgb(17_17_17/0.35)] ring-1 ring-black/10 transition-shadow focus-within:ring-2 focus-within:ring-primary",
        )}
      >
        <div className="relative min-w-0 flex-1">
          {isLink ? (
            <Link2
              className={cn(
                "pointer-events-none absolute top-1/2 left-4 -translate-y-1/2",
                "text-primary",
                large ? "size-6" : "size-5",
              )}
              aria-hidden="true"
            />
          ) : (
            <Search
              className={cn(
                "pointer-events-none absolute top-1/2 left-4 -translate-y-1/2",
                "text-muted-foreground",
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
            role={suggest ? "combobox" : undefined}
            aria-autocomplete={suggest ? "list" : undefined}
            aria-expanded={suggest ? showList : undefined}
            aria-controls={suggest ? listId : undefined}
            aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
            onKeyDown={onKeyDown}
            onFocus={() => setOpen(true)}
            className={cn(
              "pl-12",
              large
                ? "h-14 rounded-full border-0 bg-transparent text-lg placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0 md:text-lg"
                : "h-12 border-2 focus-visible:border-primary",
            )}
            {...form.register("q", {
              onChange: () => {
                setOpen(true);
                setActive(-1);
              },
              onBlur: () => {
                // Let a click on a suggestion land before the list closes.
                window.setTimeout(() => setOpen(false), 150);
              },
            })}
          />
          {suggest ? (
            <div
              className={cn(
                "absolute top-full right-0 left-0 z-30 mt-3 overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl",
                !showList && "hidden",
              )}
            >
              {suggestions.status === "loading" ? (
                <p className="px-4 py-3 text-sm text-muted-foreground" role="status">
                  Searching…
                </p>
              ) : null}
              {suggestions.status === "error" ? (
                <p className="px-4 py-3 text-sm text-destructive" role="status">
                  {suggestions.message}
                </p>
              ) : null}
              {suggestions.status === "done" && options.length === 0 ? (
                <p className="px-4 py-3 text-sm text-muted-foreground" role="status">
                  No matches yet — press Enter to search everything.
                </p>
              ) : null}
              <ul
                id={listId}
                role="listbox"
                aria-label="Suggestions"
                className="max-h-96 overflow-y-auto"
              >
                {suggestions.status === "done"
                  ? suggestions.groups.map((group) => (
                      <li key={group.kind} role="presentation">
                        <p
                          role="presentation"
                          className="px-4 pt-3 pb-1 text-xs font-semibold text-muted-foreground"
                        >
                          {kindLabels[group.kind].many}
                        </p>
                        <ul role="group" aria-label={kindLabels[group.kind].many}>
                          {group.hits.map((hit) => {
                            const index = options.indexOf(hit);
                            return (
                              <li
                                key={hit.href}
                                id={optionId(index)}
                                role="option"
                                aria-selected={index === active}
                                className={cn(
                                  "flex cursor-pointer items-center gap-3 px-4 py-2",
                                  index === active ? "bg-accent" : "hover:bg-accent",
                                )}
                                onMouseDown={(event) => {
                                  event.preventDefault();
                                  setOpen(false);
                                  go(hit.href);
                                }}
                              >
                                <KindIcon kind={group.kind} />
                                <span className="min-w-0">
                                  <span className="block truncate font-medium">{hit.title}</span>
                                  {hit.subtitle ? (
                                    <span className="block truncate text-xs text-muted-foreground">
                                      {hit.subtitle}
                                    </span>
                                  ) : null}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </li>
                    ))
                  : null}
              </ul>
            </div>
          ) : null}
        </div>
        <Button
          type="submit"
          size="lg"
          aria-busy={navigating || undefined}
          className={cn(
            large
              ? "h-12 shrink-0 rounded-full bg-black px-5 text-base text-white hover:bg-primary sm:h-[52px] sm:px-8"
              : "h-12",
            navigating && "opacity-70",
          )}
        >
          {navigating ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
          {isLink ? "Add this set" : "Search"}
        </Button>
      </div>
      <div className={cn("mt-3 min-h-5", large && "pl-6")}>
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

function KindIcon({ kind }: { kind: keyof typeof kindIcons }) {
  const Icon = kindIcons[kind];
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground"
    >
      <Icon className="size-4" />
    </span>
  );
}
