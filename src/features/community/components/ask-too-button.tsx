"use client";

import { Hand } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

/* Which IDs this browser already asked about (so the button shows "You asked"). */
const KEY = "tom-asked-v1";
const listeners = new Set<() => void>();
let cache: string | null = null;

function read(): string {
  if (cache === null) {
    try {
      cache = window.localStorage.getItem(KEY) ?? "";
    } catch {
      cache = "";
    }
  }
  return cache;
}

function remember(id: string) {
  const list = read().split(" ").filter(Boolean);
  if (list.includes(id)) return;
  cache = [...list, id].slice(-500).join(" ");
  try {
    window.localStorage.setItem(KEY, cache);
  } catch {
    // Still marked for this visit.
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * "I want to know this track too": adds the visitor to the people asking about an ID, which
 * moves it up in Know this ID? and ID Hunter. Shows how many are asking.
 */
export function AskTooButton({
  setId,
  position,
  asking,
  label,
  className,
}: {
  setId: string;
  position: number;
  /** People asking so far (comments + this button). */
  asking: number;
  /** What the ID is, for screen readers, e.g. "track 4 of Massano - Live from Medellín". */
  label: string;
  className?: string;
}) {
  const id = `${setId}:${position}`;
  const asked = useSyncExternalStore(
    subscribe,
    () => read().split(" ").includes(id),
    () => false,
  );
  const [count, setCount] = useState(asking);
  const [busy, setBusy] = useState(false);

  async function ask() {
    if (asked || busy) return;
    setBusy(true);
    remember(id);
    setCount((n) => n + 1);
    try {
      await fetch("/api/id-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setId, position }),
      });
    } catch {
      // Counted again next time; the button still shows the visitor's ask.
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={ask}
      aria-pressed={asked}
      aria-label={
        asked
          ? `You asked what ${label} is. ${count} asking.`
          : `I want to know ${label} too${count > 0 ? ` (${count} asking)` : ""}`
      }
      title={asked ? "You asked — we'll move it up for the community" : "I want to know this too"}
      className={cn(
        "tabular inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:outline-none",
        asked
          ? "bg-signal text-black"
          : "border-2 border-black bg-transparent text-black hover:bg-signal",
        className,
      )}
    >
      <Hand aria-hidden="true" className="size-3.5" />
      {count > 0 ? `${count} asking` : "Ask too"}
    </button>
  );
}
