import { slugify } from "@/lib/validation/common";

export type WriterImport = {
  title: string;
  lead: string;
  slug: string;
  body: string;
  coverAlt: string;
  /** "Editorial notes" from the writer: shown to the editor, never published. */
  notes: string;
};

const PART =
  /^[ \t]*(?:#{1,4}[ \t]*)?\**[ \t]*PART[ \t]*([1-4])(?:[ \t]*[–—:-][^\n]{0,60})?[ \t]*\**[ \t]*$/gim;

/**
 * The full answer of the article writer (PART 1 article, PART 2 SEO package, PART 3 sources,
 * PART 4 editorial notes) split into the news form fields. Text without the parts is taken as
 * the article alone.
 */
export function parseWriterOutput(raw: string): WriterImport {
  const text = raw.replace(/\r\n?/g, "\n").replace(/\\([#*_\-[\]()>|!.])/g, "$1");
  const parts: Record<string, string> = {};
  const marks = [...text.matchAll(PART)];
  if (marks.length === 0) {
    parts["1"] = text;
  } else {
    marks.forEach((mark, index) => {
      const start = (mark.index ?? 0) + mark[0].length;
      const end = marks[index + 1]?.index ?? text.length;
      parts[mark[1]!] = text.slice(start, end).trim();
    });
  }

  let article = parts["1"] ?? "";
  // SEO package written without "PART 2" right under the article.
  const seoStart = article.search(/^\**SEO TITLE\**:/m);
  let seo = parts["2"] ?? "";
  if (!seo && seoStart >= 0) {
    seo = article.slice(seoStart);
    article = article.slice(0, seoStart);
  }

  const h1 = /^#[ \t]+(.+)$/m.exec(article);
  if (h1) article = article.replace(h1[0], "");
  // The writer's picture suggestion is a note for the editor, not article text.
  const imageNotes: string[] = [];
  article = article.replace(
    /^(?:\[[^\]\n]*\b(?:image|photo)\b[^\]\n]*\]|\**(?:featured|hero) image\b[^\n]*(?:\n(?!\n)[^\n]*)*)\n?/gim,
    (found) => {
      imageNotes.push(found.trim());
      return "";
    },
  );
  article = article
    .replace(/^\s*(?:-{3,}\s*)+$/, "")
    .replace(/(?:\n\s*-{3,}\s*)+$/, "")
    .trim();

  const field = (name: string) => {
    const match = new RegExp(
      `^\\**${name}\\**:?\\**[ \\t]*([^\\n]*)((?:\\n(?![ \\t]*\\**[A-Z][A-Z /-]{2,40}\\**:)[^\\n]*)*)`,
      "m",
    ).exec(seo);
    if (!match) return "";
    return `${match[1] ?? ""}\n${match[2] ?? ""}`
      .split("\n")
      .map((line) => line.replace(/^[-*•]\s*/, "").trim())
      .filter(Boolean)
      .join(" ")
      .trim();
  };
  const title = plain(h1?.[1] ?? field("SEO TITLE")).slice(0, 200);
  const meta = plain(field("META DESCRIPTION"));
  const firstParagraph = article
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .find(
      (block) => block && !/^(#|[-*•>|!]|\d+\.)/.test(block) && !/^[A-Z0-9 &'’-]+$/.test(block),
    );
  const lead = (meta || plain(firstParagraph ?? "")).slice(0, 400);
  const slug = slugify(
    field("URL SLUG")
      .replace(/^https?:\/\/[^/]+/, "")
      .replace(/^\/?(?:news\/)?/, ""),
  ).slice(0, 120);
  const imageSeo = `${field("IMAGE SEO")}\n${imageNotes.join("\n")}`;
  const coverAlt = plain(
    /alt(?:[ -]text)?\**\s*:\s*\**\s*([^\n]+?)(?=\s*(?:caption|credit)\s*:|$)/im.exec(
      imageSeo,
    )?.[1] ?? "",
  )
    .replace(/^["“]|["”]$/g, "")
    .slice(0, 200);

  let body = article;
  const sources = (parts["3"] ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /https?:\/\//.test(line))
    .map((line) => `- ${line.replace(/^(?:[-*•]|\d+[.)])\s*/, "")}`);
  if (sources.length > 0 && !/^#{2}\s+sources\b/im.test(body)) {
    body += `\n\n## Sources\n\n${sources.join("\n")}`;
  }

  const notes = [parts["4"] ?? "", ...imageNotes].filter(Boolean).join("\n\n").trim();
  return { title, lead, slug, body: body.trim(), coverAlt, notes };
}

function plain(text: string) {
  return text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
