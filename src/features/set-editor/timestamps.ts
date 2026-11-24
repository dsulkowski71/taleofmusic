/** Longest set we accept: 48 hours (marathon sets exist; anything longer is a typo). */
export const MAX_SET_SECONDS = 48 * 60 * 60;

/**
 * Parses "m:ss", "mm:ss" or "h:mm:ss" (also "hh:mm:ss") into seconds.
 * Returns null for anything else — including minutes/seconds ≥ 60 in the wrong place.
 */
export function parseTimestamp(input: string): number | null {
  const match = /^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})$/.exec(input.trim());
  if (!match) return null;
  const [, h, m, s] = match;
  const hours = h ? Number(h) : 0;
  const minutes = Number(m);
  const seconds = Number(s);
  if (seconds >= 60) return null;
  if (h && minutes >= 60) return null;
  const total = hours * 3600 + minutes * 60 + seconds;
  return total <= MAX_SET_SECONDS ? total : null;
}

/** Formats seconds as "m:ss" or "h:mm:ss". */
export function formatTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${ss}` : `${minutes}:${ss}`;
}
