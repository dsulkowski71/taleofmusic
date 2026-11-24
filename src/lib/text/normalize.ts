/** Letters that Unicode decomposition does not reduce to plain Latin. */
const SPECIAL_LETTERS: Record<string, string> = {
  ł: "l",
  ø: "o",
  æ: "ae",
  œ: "oe",
  ß: "ss",
  đ: "d",
  ð: "d",
  þ: "th",
  ı: "i",
};

/**
 * Normalises a name for matching and search: lowercase, no diacritics, "&" → "and",
 * punctuation removed, single spaces. "Amélie Lens", "AMELIE-LENS" and "amelie lens"
 * all become "amelie lens".
 *
 * Used only to compare names — the original spelling is always kept for display.
 */
export function normalizeName(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[łøæœßđðþı]/g, (char) => SPECIAL_LETTERS[char] ?? char)
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}
