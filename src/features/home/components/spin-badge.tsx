import type { Route } from "next";
import Link from "next/link";

/**
 * Round sticker with text running along its edge — the one moving thing on the home page.
 * The rotation stops for people who prefer reduced motion (global rule in globals.css).
 */
export function SpinBadge({ href, text, center }: { href: Route; text: string; center: string }) {
  return (
    <Link
      href={href}
      className="group relative grid size-40 shrink-0 place-items-center rounded-full bg-signal text-black outline-offset-4 sm:size-48"
    >
      <svg
        viewBox="0 0 200 200"
        aria-hidden="true"
        className="badge-spin absolute inset-0 size-full"
      >
        <defs>
          <path id="spin-badge-ring" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
        </defs>
        <text className="fill-black text-[15px] font-bold tracking-[0.18em]">
          <textPath href="#spin-badge-ring">{text}</textPath>
        </text>
      </svg>
      <span className="font-display relative max-w-[6.5rem] text-center text-lg leading-tight group-hover:underline">
        {center}
      </span>
    </Link>
  );
}
