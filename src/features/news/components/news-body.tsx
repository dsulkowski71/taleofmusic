import type { ReactNode } from "react";

/**
 * Article text with a few marks, rendered without raw HTML:
 * - a blank line starts a new paragraph,
 * - "## Heading" and "### Smaller heading",
 * - lines starting with "- " make a list,
 * - **bold**, [text](https://… or /sets/…) links,
 * - a YouTube link alone on a line shows the video,
 * - ![description](https://… or /media/…) alone on a line shows a picture.
 */
export function NewsBody({ text }: { text: string }) {
  const blocks = text.replace(/\r\n/g, "\n").split(/\n{2,}/);
  return (
    <div className="space-y-5 text-[1.0625rem] leading-relaxed">
      {blocks.map((block, index) => (
        <Block key={index} block={block.trim()} />
      ))}
    </div>
  );
}

function Block({ block }: { block: string }) {
  if (!block) return null;
  if (block.startsWith("### ")) {
    return <h3 className="pt-2 text-xl font-bold">{inline(block.slice(4))}</h3>;
  }
  if (block.startsWith("## ")) {
    return <h2 className="pt-4 text-2xl font-bold">{inline(block.slice(3))}</h2>;
  }
  const lines = block.split("\n");
  if (lines.every((line) => /^[-*]\s+/.test(line))) {
    return (
      <ul className="list-disc space-y-1 pl-6">
        {lines.map((line, index) => (
          <li key={index}>{inline(line.replace(/^[-*]\s+/, ""))}</li>
        ))}
      </ul>
    );
  }
  const picture = /^!\[([^\]]*)\]\(((?:https:\/\/|\/media\/)[^)\s]+)\)$/.exec(block);
  if (picture) {
    return (
      <figure>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={picture[2]}
          alt={picture[1] ?? ""}
          loading="lazy"
          className="w-full rounded-lg"
        />
        {picture[1] ? (
          <figcaption className="mt-2 text-sm text-muted-foreground">{picture[1]}</figcaption>
        ) : null}
      </figure>
    );
  }
  const video = youtubeId(block);
  if (video) {
    return (
      <div className="aspect-video overflow-hidden rounded-lg bg-black">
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
  return (
    <p>
      {lines.map((line, index) => (
        <span key={index}>
          {index > 0 ? <br /> : null}
          {inline(line)}
        </span>
      ))}
    </p>
  );
}

function youtubeId(line: string): string | null {
  const match =
    /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})\S*$/.exec(line);
  return match ? match[1]! : null;
}

const TOKEN = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]+)\)/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    const at = match.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    if (match[1]) {
      out.push(<strong key={at}>{match[1]}</strong>);
    } else {
      const href = match[3]!;
      const external = /^https?:/.test(href);
      out.push(
        <a
          key={at}
          href={href}
          className="font-semibold text-primary underline underline-offset-2 hover:no-underline"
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
