/**
 * How a DJ played a track in the set — separate from the track's released version
 * ("Extended Mix", "Someone Remix" stay in the version field).
 */
export const PLAY_STYLES = [
  "standard",
  "mashup",
  "edit",
  "remix",
  "bootleg",
  "acapella",
  "instrumental",
] as const;
export type PlayStyle = (typeof PLAY_STYLES)[number];

export const playStyleLabels: Record<PlayStyle, string> = {
  standard: "As released",
  mashup: "Mashup",
  edit: "DJ edit",
  remix: "Unreleased remix",
  bootleg: "Bootleg",
  acapella: "Acapella",
  instrumental: "Instrumental",
};

/** Short badge text shown in public tracklists (nothing for "as released"). */
export const playStyleBadges: Record<PlayStyle, string | null> = {
  standard: null,
  mashup: "Mashup",
  edit: "Edit",
  remix: "ID remix",
  bootleg: "Bootleg",
  acapella: "Acapella",
  instrumental: "Instrumental",
};

/**
 * Suggests a play style from the way a tracklist line is written. Only clear words count;
 * an official "Radio Edit" or "Someone Remix" is a released version, not a DJ's own take.
 * The editor always sees the suggestion and can change it.
 */
export function detectPlayStyle(parts: {
  artist?: string | null;
  title?: string | null;
  version?: string | null;
}): PlayStyle {
  const text = [parts.artist, parts.title, parts.version].filter(Boolean).join(" ").toLowerCase();
  if (!text) return "standard";
  const title = ` ${(parts.title ?? "").toLowerCase()} `;
  if (/\bmash[\s-]?up\b/.test(text) || /\svs\.?\s/.test(title)) return "mashup";
  if (/\ba[\s-]?c+ap+el+a\b|\bacapella\b/.test(text)) return "acapella";
  if (/\bbootleg\b/.test(text)) return "bootleg";
  if (/\binstrumental\b/.test(text)) return "instrumental";
  if (/\bid\s+remix\b/.test(text)) return "remix";
  if (/\b(re-?edit|rework|refix)\b/.test(text)) return "edit";
  return "standard";
}
