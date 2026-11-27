import { RADIO_SHOWS } from "@/features/set-editor/radio-shows";
import { normalizeName } from "@/lib/text/normalize";

/**
 * What kind of recording a set is, read from what the site already knows about it: a radio show
 * episode, a guest mix, a festival or club set, a b2b. Shown as a label; nothing is stored.
 */
export type SetFormat =
  "Radio Show" | "Guest Mix" | "Festival Set" | "Club Set" | "Live Set" | "DJ Set";

const SHOW_NAMES = RADIO_SHOWS.map((show) => normalizeName(show.name));

export function setFormat(set: {
  displayTitle: string;
  performers: { name: string }[];
  event: { name: string } | null;
  festival: unknown;
  venue: unknown;
}): { format: SetFormat; b2b: boolean } {
  const title = normalizeName(set.displayTitle);
  const event = normalizeName(set.event?.name ?? "");
  const b2b = set.performers.length > 1 || /\bb2b\b/.test(title);
  const radio = SHOW_NAMES.some(
    (name) =>
      event === name ||
      new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\d+$`).test(event),
  );
  if (radio) return { format: /guest/.test(title) ? "Guest Mix" : "Radio Show", b2b };
  if (/\bguest mix\b/.test(title)) return { format: "Guest Mix", b2b };
  if (set.festival) return { format: "Festival Set", b2b };
  if (set.venue) return { format: "Club Set", b2b };
  if (/\blive set\b|\blive act\b/.test(title)) return { format: "Live Set", b2b };
  return { format: "DJ Set", b2b };
}
