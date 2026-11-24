"use client";

import { ClipboardPaste } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { proposalsToEntries } from "@/features/set-editor/proposals";
import type { EditorEntry } from "@/features/set-editor/schema";
import { MAX_ENTRIES } from "@/features/set-editor/schema";
import { parseTracklistFromText } from "@/features/set-editor/tracklist-parser";

const MAX_PASTE_LENGTH = 100_000;

type PasteTracklistProps = {
  /** Number of rows already in the editor (decides the wording and the limit). */
  currentCount: number;
  onApply: (entries: EditorEntry[], mode: "replace" | "append") => void;
};

/**
 * Paste a whole tracklist at once (from a description, a comment, a forum post…).
 * Each recognised line becomes a row with its time, artist, title and version.
 */
export function PasteTracklist({ currentCount, onApply }: PasteTracklistProps) {
  const id = useId();
  const [open, setOpen] = useState(currentCount === 0);
  const [text, setText] = useState("");
  const [message, setMessage] = useState<{ tone: "hint" | "error"; text: string } | null>(null);

  const apply = (mode: "replace" | "append") => {
    const proposals = parseTracklistFromText(text.slice(0, MAX_PASTE_LENGTH), {
      origin: "pasted",
      lenient: true,
    });
    if (proposals.length === 0) {
      setMessage({
        tone: "error",
        text: "No tracks recognised. Put one track per line, e.g. “01. Artist - Title | 00:20”.",
      });
      return;
    }
    const room = mode === "replace" ? MAX_ENTRIES : MAX_ENTRIES - currentCount;
    const entries = proposalsToEntries(proposals).slice(0, Math.max(0, room));
    const lines = text.split(/\r?\n/).filter((line) => line.trim()).length;
    const skipped = lines - proposals.length;
    onApply(entries, mode);
    setText("");
    setMessage({
      tone: "hint",
      text: `${entries.length} ${entries.length === 1 ? "track" : "tracks"} added${
        skipped > 0 ? `, ${skipped} ${skipped === 1 ? "line" : "lines"} skipped (not a track)` : ""
      }. Check each row before saving.`,
    });
  };

  if (!open) {
    return (
      <div className="mt-4">
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
          <ClipboardPaste aria-hidden="true" /> Paste a tracklist
        </Button>
        {message ? (
          <FormMessage tone={message.tone} className="mt-2" role="status">
            {message.text}
          </FormMessage>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mt-6 rounded-lg border border-dashed border-input p-4">
      <label htmlFor={id} className="text-sm font-semibold">
        Paste a tracklist
      </label>
      <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">
        One track per line. Numbers, times like 00:20 or [00:20](link), and versions in brackets are
        recognised automatically.
      </p>
      <textarea
        id={id}
        rows={8}
        value={text}
        maxLength={MAX_PASTE_LENGTH}
        onChange={(event) => setText(event.target.value)}
        aria-describedby={`${id}-hint`}
        placeholder={
          "01. Intro | 00:00\n02. Artist - Title | 00:20\n03. Artist - Title (Someone Remix) | 01:28"
        }
        className="mt-3 w-full rounded-md border border-input bg-card p-3 font-sans text-sm text-foreground placeholder:text-muted-foreground"
        spellCheck={false}
      />
      <div className="mt-3 flex flex-wrap gap-3">
        <Button type="button" size="sm" disabled={!text.trim()} onClick={() => apply("replace")}>
          {currentCount > 0 ? "Replace tracklist" : "Add tracks"}
        </Button>
        {currentCount > 0 ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!text.trim()}
            onClick={() => apply("append")}
          >
            Add to the end
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Close
        </Button>
      </div>
      {message ? (
        <FormMessage
          tone={message.tone}
          className="mt-3"
          role={message.tone === "error" ? "alert" : "status"}
        >
          {message.text}
        </FormMessage>
      ) : null}
    </div>
  );
}
