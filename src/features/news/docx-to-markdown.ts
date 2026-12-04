/**
 * A Word file (.docx) read in the browser, turned into the article's Markdown: headings,
 * lists, bold/italic, links and tables. No library: a .docx is a zip, unpacked here with the
 * browser's own DecompressionStream.
 */
export async function docxToMarkdown(file: Blob): Promise<string> {
  const files = await unzip(new Uint8Array(await file.arrayBuffer()), [
    "word/document.xml",
    "word/_rels/document.xml.rels",
  ]);
  const documentXml = files.get("word/document.xml");
  if (!documentXml) throw new Error("This is not a Word (.docx) file.");
  const parser = new DOMParser();
  const links = new Map<string, string>();
  const rels = files.get("word/_rels/document.xml.rels");
  if (rels) {
    for (const rel of Array.from(
      parser.parseFromString(rels, "application/xml").getElementsByTagName("Relationship"),
    )) {
      links.set(rel.getAttribute("Id") ?? "", rel.getAttribute("Target") ?? "");
    }
  }
  const doc = parser.parseFromString(documentXml, "application/xml");
  const body = doc.getElementsByTagName("w:body")[0];
  if (!body) return "";
  const blocks: string[] = [];
  let list: string[] = [];
  const flushList = () => {
    if (list.length > 0) blocks.push(list.join("\n"));
    list = [];
  };
  for (const node of Array.from(body.children)) {
    if (node.tagName === "w:p") {
      const style = attr(first(node, "w:pStyle"), "w:val") ?? "";
      const text = runs(node, links).trim();
      const numbered = first(node, "w:numPr") !== null || /^List/i.test(style);
      if (!text) {
        flushList();
        continue;
      }
      if (numbered) {
        list.push(`- ${text}`);
        continue;
      }
      flushList();
      const level = /^(?:Heading|Nagwek|Nagłówek)\s?(\d)/i.exec(style)?.[1];
      if (/^Title$|^Tytu/i.test(style)) blocks.push(`# ${strip(text)}`);
      else if (level) blocks.push(`${"#".repeat(Math.min(4, Number(level) + 1))} ${strip(text)}`);
      else if (/Quote|Cytat/i.test(style)) blocks.push(`> ${text}`);
      else blocks.push(text);
    } else if (node.tagName === "w:tbl") {
      flushList();
      const rows = Array.from(node.getElementsByTagName("w:tr")).map((row) =>
        Array.from(row.getElementsByTagName("w:tc")).map((cell) =>
          Array.from(cell.getElementsByTagName("w:p"))
            .map((p) => runs(p, links).trim())
            .filter(Boolean)
            .join(" ")
            .replace(/\|/g, "/"),
        ),
      );
      if (rows.length > 0) {
        const width = Math.max(...rows.map((row) => row.length));
        const line = (row: string[]) =>
          `| ${Array.from({ length: width }, (_, i) => row[i] ?? "").join(" | ")} |`;
        blocks.push(
          [line(rows[0]!), `|${" --- |".repeat(width)}`, ...rows.slice(1).map(line)].join("\n"),
        );
      }
    }
  }
  flushList();
  return blocks.join("\n\n");
}

function first(node: Element, tag: string): Element | null {
  return node.getElementsByTagName(tag)[0] ?? null;
}

function attr(node: Element | null, name: string): string | null {
  return node ? node.getAttribute(name) : null;
}

function strip(text: string) {
  return text.replace(/\*\*|(?<!\*)\*(?!\*)/g, "");
}

/** The text of a paragraph, with **bold**, *italic* and [links](…). */
function runs(paragraph: Element, links: Map<string, string>): string {
  let out = "";
  for (const child of Array.from(paragraph.children)) {
    if (child.tagName === "w:r") out += run(child);
    else if (child.tagName === "w:hyperlink") {
      const text = Array.from(child.getElementsByTagName("w:r")).map(run).join("");
      const href = links.get(child.getAttribute("r:id") ?? "");
      out += href && /^https?:\/\//.test(href) ? `[${strip(text)}](${href})` : text;
    } else if (child.tagName === "w:ins" || child.tagName === "w:smartTag") {
      out += Array.from(child.getElementsByTagName("w:r")).map(run).join("");
    }
  }
  return out.replace(/\*\*\s*\*\*/g, "").replace(/\*\*\*\*/g, "");
}

function run(node: Element): string {
  let text = "";
  for (const child of Array.from(node.children)) {
    if (child.tagName === "w:t") text += child.textContent ?? "";
    else if (child.tagName === "w:tab") text += " ";
    else if (child.tagName === "w:br") text += "\n";
  }
  if (!text.trim()) return text;
  const props = first(node, "w:rPr");
  const on = (tag: string) => {
    const el = props ? first(props, tag) : null;
    return el !== null && !/^(?:0|false)$/.test(el.getAttribute("w:val") ?? "");
  };
  const [, before = "", core = "", after = ""] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? [];
  let marked = core;
  if (on("w:i")) marked = `*${marked}*`;
  if (on("w:b")) marked = `**${marked}**`;
  return before + marked + after;
}

/** Reads the named files out of a zip (stored or deflated entries). */
async function unzip(bytes: Uint8Array, names: string[]): Promise<Map<string, string>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error("This is not a Word (.docx) file.");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const out = new Map<string, string>();
  const decoder = new TextDecoder();
  for (let n = 0; n < count && view.getUint32(at, true) === 0x02014b50; n++) {
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extraLength + commentLength;
    if (!names.includes(name)) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.slice(start, start + size);
    if (method === 0) out.set(name, decoder.decode(data));
    else if (method === 8) {
      const stream = new Blob([data as BlobPart])
        .stream()
        .pipeThrough(new DecompressionStream("deflate-raw"));
      out.set(name, await new Response(stream).text());
    }
  }
  return out;
}
