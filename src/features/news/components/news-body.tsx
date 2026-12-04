import type { ReactNode } from "react";
import { slugify } from "@/lib/validation/common";

/**
 * Article text with a few marks, rendered without raw HTML (pasted Markdown works too):
 * - a blank line starts a new paragraph,
 * - "## Heading", "### Smaller heading" (a "# Title" at the very top is the article's own
 *   title and is left out),
 * - "- item" or "1. item" lists, "> quote", "---" a divider,
 * - tables written with "|",
 * - **bold**, *italic*, [text](https://… or /sets/…) links,
 * - a YouTube link alone on a line shows the video,
 * - ![description](https://… or /media/…) alone on a line shows a picture.
 */
export function NewsBody({ text, skipTitle }: { text: string; skipTitle?: string }) {
  const all = mergeBoxes(splitBlocks(clean(text)));
  const blocks = all.length > 0 && isTitle(all[0]!, skipTitle) ? all.slice(1) : all;
  const leadIndex = blocks.findIndex(isParagraph);
  return (
    <div className="space-y-6 text-[1.125rem] leading-[1.75] text-foreground/90">
      {blocks.map((block, index) => (
        <Block key={index} block={block} lead={index === leadIndex} />
      ))}
    </div>
  );
}

/** Questions and answers under an "FAQ" / "Frequently asked questions" heading. */
export function newsFaq(text: string): { question: string; answer: string }[] {
  const blocks = splitBlocks(clean(text));
  const out: { question: string; answer: string }[] = [];
  let inFaq = false;
  let current: { question: string; answer: string[] } | null = null;
  const flush = () => {
    if (current && current.answer.length > 0) {
      out.push({ question: current.question, answer: current.answer.join(" ") });
    }
    current = null;
  };
  for (const block of blocks) {
    const h2 = /^#{1,2}\s+(.+)$/.exec(block);
    if (h2) {
      flush();
      inFaq = /\bfaqs?\b|frequently asked/i.test(h2[1]!);
      continue;
    }
    if (!inFaq) continue;
    const question = /^(?:#{3,4}\s+|\*\*)(.+?\?)\**$/.exec(block.split("\n")[0]!.trim());
    if (question) {
      flush();
      current = { question: plain(question[1]!), answer: [] };
      const rest = block.split("\n").slice(1).join(" ").trim();
      if (rest) current.answer.push(plain(rest));
    } else if (current && isParagraph(block)) {
      (current as { answer: string[] }).answer.push(plain(block));
    }
  }
  flush();
  return out;
}

/** The level-2 headings, for the "In this article" list. */
export function newsHeadings(text: string): { id: string; title: string }[] {
  return splitBlocks(clean(text)).flatMap((block, index) => {
    if (index === 0 && /^#\s/.test(block)) return [];
    const match = /^#{1,2}\s+(.+)$/.exec(block);
    return match ? [{ id: headingId(match[1]!), title: plain(match[1]!) }] : [];
  });
}

/** The first picture written in the text (used as the main picture when none is set). */
export function firstPicture(text: string): { src: string; alt: string } | null {
  const match = /!\[([^\]]*)\]\(((?:https:\/\/|\/media\/)[^)\s]+)\)/.exec(text);
  return match ? { src: match[2]!, alt: match[1] ?? "" } : null;
}

/** Text without the given picture line (when it is shown above the article instead). */
export function withoutPicture(text: string, src: string): string {
  return text.replace(new RegExp(`!\\[[^\\]]*\\]\\(${escapeRegExp(src)}\\)\\n?`), "");
}

/** Reading time in minutes, at about 230 words a minute. */
export function readingMinutes(text: string): number {
  return Math.max(1, Math.round(plain(text).split(/\s+/).filter(Boolean).length / 230));
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Pasted text: Windows line ends, escaped marks ("\#", "\*"), trailing spaces. */
function clean(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\\([#*_\-[\]()>|!.])/g, "$1")
    .replace(/[ \t]+$/gm, "");
}

function splitBlocks(text: string): string[] {
  const blocks: string[] = [];
  for (const chunk of text.split(/\n{2,}/)) {
    // A heading or a divider followed directly by text on the next line: separate blocks.
    let current: string[] = [];
    for (const line of chunk.split("\n")) {
      if (/^#{1,4}\s/.test(line) || /^(?:-{3,}|\*{3,})$/.test(line.trim())) {
        if (current.length > 0) blocks.push(current.join("\n").trim());
        blocks.push(line.trim());
        current = [];
      } else {
        current.push(line);
      }
    }
    if (current.length > 0) blocks.push(current.join("\n").trim());
  }
  return blocks.filter(Boolean);
}

const BOX = "\u0000box:";
type BoxKind = "facts" | "update" | "spotlight" | "note";

/** "FESTIVAL QUICK FACTS", "**Festival update**", "### Artist Spotlight": the label of a box. */
function boxLabel(line: string): { kind: BoxKind; label: string } | null {
  const bare = line
    .trim()
    .replace(/^#{3,4}\s+/, "")
    .replace(/^\*\*(.+)\*\*$/, "$1")
    .replace(/:$/, "")
    .trim();
  const shouting = /^[A-Z0-9][A-Z0-9 &'’.\-–]{3,60}$/.test(bare) && /[A-Z]{3}/.test(bare);
  const kind: BoxKind | null = /quick facts|key facts|at a glance|fact ?file|in brief/i.test(bare)
    ? "facts"
    : /\bupdate\b|breaking|announcement|editor'?s note/i.test(bare)
      ? "update"
      : /spotlight|profile|who is/i.test(bare)
        ? "spotlight"
        : null;
  const marked = line.trim() !== bare; // a heading or a bold line
  if (kind && (shouting || marked) && bare.split(/\s+/).length <= 6) return { kind, label: bare };
  if (shouting && !marked && bare.split(/\s+/).length >= 3) return { kind: "note", label: bare };
  return null;
}

/** A box label and the text under it become one box block. */
function mergeBoxes(blocks: string[]): string[] {
  const out: string[] = [];
  for (let index = 0; index < blocks.length; index++) {
    const [first = "", ...rest] = blocks[index]!.split("\n");
    const box = boxLabel(first);
    if (!box) {
      out.push(blocks[index]!);
      continue;
    }
    const inner = rest.length > 0 ? [rest.join("\n")] : [];
    const most = box.kind === "spotlight" ? 4 : 1;
    while (inner.length < most && index + 1 < blocks.length) {
      const next = blocks[index + 1]!;
      if (
        /^#{1,4}\s/.test(next) ||
        /^(?:-{3,}|\*{3,})$/.test(next) ||
        boxLabel(next.split("\n")[0]!)
      ) {
        break;
      }
      inner.push(next);
      index++;
    }
    if (inner.length === 0) {
      out.push(blocks[index]!);
      continue;
    }
    out.push(`${BOX}${box.kind}:${box.label}\n${inner.join("\n\n")}`);
  }
  return out;
}

function Box({ block }: { block: string }) {
  const [head = "", ...rest] = block.slice(BOX.length).split("\n");
  const kind = head.slice(0, head.indexOf(":")) as BoxKind;
  const label = head.slice(head.indexOf(":") + 1);
  const inner = rest.join("\n").split(/\n{2,}/);
  const style =
    kind === "update"
      ? "border-l-4 border-primary bg-primary/10"
      : kind === "facts"
        ? "border border-border bg-muted/60"
        : "border border-border";
  return (
    <aside className={`my-8 rounded-xl p-5 sm:p-6 ${style}`}>
      <p className="text-xs font-bold tracking-[0.12em] text-primary uppercase">{label}</p>
      <div className="mt-3 space-y-3 text-base leading-relaxed">
        {inner.map((part, index) =>
          kind === "facts" &&
          part.split("\n").every((line) => /^[-*•]\s+[^:]{1,40}:\s/.test(line)) ? (
            <dl key={index} className="grid gap-x-4 gap-y-2 sm:grid-cols-[auto_1fr]">
              {part.split("\n").map((line, row) => {
                const [, key = "", value = ""] = /^[-*•]\s+([^:]+):\s*(.*)$/.exec(line) ?? [];
                return (
                  <div key={row} className="contents">
                    <dt className="font-semibold text-muted-foreground">{plain(key)}</dt>
                    <dd className="text-foreground">{inline(value)}</dd>
                  </div>
                );
              })}
            </dl>
          ) : (
            <Block key={index} block={part} lead={false} />
          ),
        )}
      </div>
    </aside>
  );
}

function isTitle(block: string, title?: string) {
  if (/^#\s/.test(block)) return true;
  return title ? plain(block).toLowerCase() === title.toLowerCase() : false;
}

function isParagraph(block: string) {
  return (
    !block.startsWith(BOX) &&
    !/^(#|[-*•]\s|\d+[.)]\s|>|\||!\[|https?:\/\/|-{3,}|\*\*[^*]+\*\*$)/.test(block)
  );
}

function headingId(text: string) {
  return slugify(plain(text)) || "section";
}

function plain(text: string) {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>|]/g, "")
    .trim();
}

function Block({ block, lead }: { block: string; lead: boolean }) {
  if (block.startsWith(BOX)) return <Box block={block} />;
  const heading = /^(#{1,4})\s+(.+)$/.exec(block);
  if (heading) {
    const level = heading[1]!.length;
    const content = heading[2]!;
    if (level <= 2) {
      return (
        <h2
          id={headingId(content)}
          className="scroll-mt-24 border-t border-border pt-8 text-2xl leading-tight font-bold text-foreground sm:text-[1.75rem]"
        >
          {inline(content)}
        </h2>
      );
    }
    if (level === 3) {
      return <h3 className="pt-2 text-xl font-bold text-foreground">{inline(content)}</h3>;
    }
    return (
      <h4 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">
        {inline(content)}
      </h4>
    );
  }
  if (/^(?:-{3,}|\*{3,})$/.test(block)) return <hr className="border-border" />;

  const lines = block.split("\n").filter((line) => line.trim());
  if (lines.every((line) => /^[-*•]\s+/.test(line))) {
    return (
      <ul className="list-disc space-y-2 pl-6 marker:text-primary">
        {lines.map((line, index) => (
          <li key={index}>{inline(line.replace(/^[-*•]\s+/, ""))}</li>
        ))}
      </ul>
    );
  }
  if (lines.every((line) => /^\d+[.)]\s+/.test(line))) {
    return (
      <ol className="list-decimal space-y-2 pl-6 marker:font-bold marker:text-primary">
        {lines.map((line, index) => (
          <li key={index}>{inline(line.replace(/^\d+[.)]\s+/, ""))}</li>
        ))}
      </ol>
    );
  }
  if (lines.every((line) => line.startsWith(">"))) {
    const quoted = lines.map((line) => line.replace(/^>\s?/, "").trim()).filter(Boolean);
    // "> — Name, source" as the last line: who said it.
    const by = quoted.length > 1 ? /^[—–-]{1,2}\s*(.+)$/.exec(quoted.at(-1)!)?.[1] : undefined;
    const words = by ? quoted.slice(0, -1) : quoted;
    return (
      <figure className="my-8 border-l-4 border-primary py-1 pl-5">
        <blockquote className="text-xl leading-snug font-semibold text-foreground">
          {inline(words.join(" "))}
        </blockquote>
        {by ? (
          <figcaption className="mt-3 text-sm text-muted-foreground">— {inline(by)}</figcaption>
        ) : null}
      </figure>
    );
  }
  if (lines.length >= 2 && lines.every((line) => line.trim().startsWith("|"))) {
    return <Table lines={lines} />;
  }
  const picture = /^!\[([^\]]*)\]\(((?:https:\/\/|\/media\/)[^)\s]+)\)$/.exec(block);
  if (picture) {
    return (
      <figure className="my-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picture[2]} alt={picture[1] ?? ""} loading="lazy" className="w-full rounded-xl" />
        {picture[1] ? (
          <figcaption className="mt-2 text-sm text-muted-foreground">{picture[1]}</figcaption>
        ) : null}
      </figure>
    );
  }
  const video = youtubeId(block);
  if (video) {
    return (
      <div className="my-8 aspect-video overflow-hidden rounded-xl bg-black">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${video}`}
          title="Video"
          className="h-full w-full border-0"
          loading="lazy"
          allow="encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );
  }
  // A line in bold only ("**Dates: 17–19 July 2027**"): a fact line under a heading.
  if (lines.length === 1 && /^\*\*[^*]+\*\*$/.test(block)) {
    return (
      <p className="text-base font-semibold text-primary">{block.replace(/^\*\*|\*\*$/g, "")}</p>
    );
  }
  return (
    <p
      className={
        lead
          ? "text-[1.25rem] leading-relaxed text-foreground first-letter:float-left first-letter:mt-1 first-letter:mr-2 first-letter:text-6xl first-letter:leading-[0.8] first-letter:font-bold first-letter:text-primary"
          : undefined
      }
    >
      {lines.map((line, index) => (
        <span key={index}>
          {index > 0 ? <br /> : null}
          {inline(line)}
        </span>
      ))}
    </p>
  );
}

function Table({ lines }: { lines: string[] }) {
  const rows = lines
    .filter((line) => !/^\|?[\s:|-]+\|?$/.test(line.trim()))
    .map((line) =>
      line
        .trim()
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((cell) => cell.trim()),
    );
  const [head, ...body] = rows;
  if (!head) return null;
  return (
    <div className="my-6 overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-left text-base">
        <thead className="bg-muted">
          <tr>
            {head.map((cell, index) => (
              <th key={index} scope="col" className="px-4 py-3 font-bold">
                {inline(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {body.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, index) => (
                <td key={index} className="px-4 py-3 align-top">
                  {inline(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function youtubeId(line: string): string | null {
  const match =
    /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})\S*$/.exec(line);
  return match ? match[1]! : null;
}

const TOKEN =
  /\*\*([^*]+)\*\*|\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]+)\)|(?<![\w*])\*([^*\s][^*]*)\*(?![\w*])/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const at = match.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    if (match[1]) {
      out.push(
        <strong key={at} className="font-bold text-foreground">
          {match[1]}
        </strong>,
      );
    } else if (match[4]) {
      out.push(<em key={at}>{match[4]}</em>);
    } else {
      const href = match[3]!;
      const external =
        /^https?:/.test(href) && !/^https?:\/\/(?:www\.)?taleofmusic\.com/.test(href);
      out.push(
        <a
          key={at}
          href={href}
          className="font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
          {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
        >
          {match[2]}
        </a>,
      );
    }
    last = at + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
