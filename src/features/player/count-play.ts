"use client";

/** Tells the site a track inside a set was played (for "Popular this week"). Fire and forget. */
export function countPlay(slug: string, seconds: number) {
  try {
    const body = JSON.stringify({ slug, seconds: Math.floor(seconds) });
    if (!navigator.sendBeacon?.("/api/plays", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/plays", { method: "POST", body, keepalive: true }).catch(() => {});
    }
  } catch {
    // Counting is optional.
  }
}
