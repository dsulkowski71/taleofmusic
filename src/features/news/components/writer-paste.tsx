"use client";

import { useState } from "react";
import { docxToMarkdown } from "@/features/news/docx-to-markdown";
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
  const [fileNote, setFileNote] = useState<string | null>(null);

  async function load(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setFileNote(null);
    try {
      const content = /\.docx$/i.test(file.name)
        ? await docxToMarkdown(file)
        : /\.html?$/i.test(file.name)
          ? htmlToText(await file.text())
          : await file.text();
      if (!content.trim()) throw new Error("The file is empty.");
      fill(content);
      setFileNote(`Loaded from ${file.name}.`);
    } catch (error) {
      setFileNote(
        error instanceof Error && error.message
          ? `Couldn't read ${file.name}: ${error.message}`
          : `Couldn't read ${file.name}.`,
      );
    }
  }

  function fill(source = text) {
    const result = parseWriterOutput(source);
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
        Load an article from a file or paste it (fills in the form)
      </summary>
      <label htmlFor="news-file" className="mt-3 block text-sm font-semibold">
        From a file: Word (.docx), Markdown (.md), text (.txt) or web page (.html)
      </label>
      <input
        id="news-file"
        type="file"
        accept=".docx,.md,.markdown,.txt,.html,.htm,text/plain,text/markdown,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={(event) => void load(event.currentTarget)}
        className={className}
      />
      {fileNote ? <p className="mt-1 text-xs text-muted-foreground">{fileNote}</p> : null}
      <p className="mt-3 text-sm font-semibold">…or paste the text</p>
      <p className="mt-2 text-xs text-muted-foreground">
        Paste the whole answer: the article, SEO package, sources and notes. The headline, lead,
        address, picture description and text are filled in; sources go to the end of the article;
        editorial notes are shown here only.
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
        onClick={() => fill()}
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

/** A saved web page or Google Docs "Web page (.html)" download, as Markdown-like text. */
function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out: string[] = [];
  const walk = (node: Element) => {
    for (const el of Array.from(node.children)) {
      const tag = el.tagName.toLowerCase();
      const text = inlineText(el).trim();
      if (/^h[1-4]$/.test(tag)) {
        if (text) out.push(`${"#".repeat(Number(tag[1]))} ${text.replace(/\*\*/g, "")}`);
      } else if (tag === "p") {
        if (text) out.push(text);
      } else if (tag === "ul" || tag === "ol") {
        const items = Array.from(el.children)
          .map((li) => inlineText(li).trim())
          .filter(Boolean);
        if (items.length > 0) {
          out.push(items.map((item, i) => (tag === "ol" ? `${i + 1}. ` : "- ") + item).join("\n"));
        }
      } else if (tag === "blockquote") {
        if (text) out.push(`> ${text}`);
      } else if (tag === "table") {
        const rows = Array.from(el.querySelectorAll("tr")).map((tr) =>
          Array.from(tr.children).map((cell) => inlineText(cell).trim().replace(/\|/g, "/")),
        );
        if (rows.length > 0) {
          const width = Math.max(...rows.map((row) => row.length));
          const line = (row: string[]) =>
            `| ${Array.from({ length: width }, (_, i) => row[i] ?? "").join(" | ")} |`;
          out.push(
            [line(rows[0]!), `|${" --- |".repeat(width)}`, ...rows.slice(1).map(line)].join("\n"),
          );
        }
      } else if (!["script", "style", "head", "nav", "footer"].includes(tag)) {
        walk(el);
      }
    }
  };
  walk(doc.body);
  return out.join("\n\n");
}

function inlineText(node: Node): string {
  let out = "";
  node.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      out += (child.textContent ?? "").replace(/\s+/g, " ");
      return;
    }
    if (!(child instanceof Element)) return;
    const tag = child.tagName.toLowerCase();
    const inner = inlineText(child);
    const weight = child.getAttribute("style") ?? "";
    if (tag === "a" && /^https?:\/\//.test(child.getAttribute("href") ?? "") && inner.trim()) {
      out += `[${inner.trim()}](${realLink(child.getAttribute("href")!)})`;
    } else if (
      (tag === "strong" || tag === "b" || /font-weight:\s*(?:700|bold)/.test(weight)) &&
      inner.trim()
    ) {
      out += `**${inner.trim()}** `;
    } else if (tag === "br") {
      out += "\n";
    } else {
      out += inner;
    }
  });
  return out;
}

/** Google Docs wraps links as google.com/url?q=…: the real address. */
function realLink(href: string): string {
  try {
    const url = new URL(href);
    if (/(^|\.)google\.[a-z.]+$/.test(url.hostname) && url.pathname === "/url") {
      return url.searchParams.get("q") ?? href;
    }
  } catch {
    // Not a full address: keep it.
  }
  return href;
}
