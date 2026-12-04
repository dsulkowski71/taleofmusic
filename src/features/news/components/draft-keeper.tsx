"use client";

import { useEffect, useState } from "react";

const FIELDS = ["news-title", "news-lead", "news-body", "news-alt", "news-slug", "news-author"];

/**
 * Keeps a copy of the article form in this browser while it is being written, so the text is
 * not lost when sending fails (for example after the site was updated while the form was open).
 */
export function DraftKeeper({ articleId }: { articleId: string | null }) {
  const key = `news-draft:${articleId ?? "new"}`;
  const [saved, setSaved] = useState<Record<string, string> | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      const draft = raw ? (JSON.parse(raw) as Record<string, string>) : null;
      const differs =
        draft &&
        FIELDS.some((id) => {
          const element = document.getElementById(id) as HTMLInputElement | null;
          return element && (draft[id] ?? "") !== element.value && draft[id];
        });
      if (differs) queueMicrotask(() => setSaved(draft));
    } catch {
      // Storage unavailable: nothing to restore.
    }
    const form = document.getElementById("news-body")?.closest("form");
    if (!form) return;
    const store = () => {
      try {
        const draft: Record<string, string> = {};
        for (const id of FIELDS) {
          const element = document.getElementById(id) as HTMLInputElement | null;
          if (element) draft[id] = element.value;
        }
        localStorage.setItem(key, JSON.stringify(draft));
      } catch {
        // Storage full or blocked: the form still works.
      }
    };
    form.addEventListener("input", store);
    return () => form.removeEventListener("input", store);
  }, [key]);

  if (!saved) return null;
  return (
    <div className="rounded-md border border-primary bg-primary/10 p-3 text-sm">
      <p className="font-semibold">There is an unsaved version of this article in this browser.</p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className="rounded-full bg-primary px-4 py-1.5 font-semibold text-primary-foreground"
          onClick={() => {
            for (const id of FIELDS) {
              const element = document.getElementById(id) as HTMLInputElement | null;
              if (element && saved[id]) element.value = saved[id];
            }
            setSaved(null);
          }}
        >
          Restore it
        </button>
        <button
          type="button"
          className="rounded-full border border-border px-4 py-1.5 font-semibold"
          onClick={() => {
            try {
              localStorage.removeItem(key);
            } catch {
              // ignore
            }
            setSaved(null);
          }}
        >
          Discard
        </button>
      </div>
    </div>
  );
}
