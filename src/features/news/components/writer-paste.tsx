"use client";

import { useState } from "react";
import { parseWriterOutput } from "@/features/news/writer-import";

const fields = [
  ["news-title", "title"],
  ["news-lead", "lead"],
  ["news-slug", "slug"],
  ["news-body", "body"],
  ["news-alt", "coverAlt"],
] as const;

/** Paste the article writer's whole answer: the form fields are filled in from it. */
export function WriterPaste({ className }: { className: string }) {
  const [text, setText] = useState("");
  const [notes, setNotes] = useState<string | null>(null);

  function fill() {
    const result = parseWriterOutput(text);
    for (const [id, key] of fields) {
      const element = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null;
      if (element && result[key]) element.value = result[key];
    }
    setNotes(result.notes || "");
    setText("");
  }

  return (
    <details className="rounded-md border border-dashed border-border p-4">
      <summary className="cursor-pointer text-sm font-semibold">
        Paste an article from the writer (fills in the form)
      </summary>
      <p className="mt-2 text-xs text-muted-foreground">
        Paste the whole answer: the article, SEO package, sources and notes. The headline, lead,
        address, picture description and text are filled in; sources go to the end of the
        article; editorial notes are shown here only.
      </p>
      <textarea
        aria-label="Writer's answer"
        rows={8}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className={`${className} font-mono`}
      />
      <button
        type="button"
        onClick={fill}
        disabled={!text.trim()}
        className="mt-2 rounded-full border border-border px-4 py-1.5 text-sm font-semibold hover:bg-muted disabled:opacity-50"
      >
        Fill in the form
      </button>
      {notes ? (
        <div className="mt-3 rounded-md bg-muted p-3 text-xs whitespace-pre-wrap">
          <p className="font-semibold">Editorial notes (check before publishing):</p>
          {notes}
        </div>
      ) : notes === "" ? (
        <p className="mt-3 text-xs text-muted-foreground">Form filled in.</p>
      ) : null}
    </details>
  );
}
