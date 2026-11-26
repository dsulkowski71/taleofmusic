/**
 * Music genres. Sets carry up to three; artists and tracks take theirs from the sets they
 * appear in, so nothing has to be kept up to date by hand. The list lives in code: a genre
 * is added here, never typed freely.
 */
export const GENRES = [
  { slug: "trance", name: "Trance", words: ["trance"] },
  { slug: "uplifting-trance", name: "Uplifting Trance", words: ["uplifting trance", "uplifting"] },
  { slug: "psytrance", name: "Psytrance", words: ["psytrance", "psy-trance", "psy trance", "goa"] },
  {
    slug: "progressive-house",
    name: "Progressive House",
    words: ["progressive house", "progressive"],
  },
  { slug: "house", name: "House", words: ["house"] },
  { slug: "deep-house", name: "Deep House", words: ["deep house"] },
  { slug: "tech-house", name: "Tech House", words: ["tech house", "tech-house"] },
  { slug: "afro-house", name: "Afro House", words: ["afro house", "afro-house"] },
  {
    slug: "melodic-house-techno",
    name: "Melodic House & Techno",
    words: ["melodic house", "melodic techno", "afterlife"],
  },
  { slug: "techno", name: "Techno", words: ["techno"] },
  { slug: "hard-techno", name: "Hard Techno", words: ["hard techno", "hardtechno"] },
  { slug: "minimal", name: "Minimal / Deep Tech", words: ["minimal", "deep tech"] },
  {
    slug: "big-room",
    name: "Big Room / Mainstage",
    words: ["big room", "bigroom", "mainstage", "main stage"],
  },
  { slug: "electro-house", name: "Electro House", words: ["electro house", "electro"] },
  { slug: "future-house", name: "Future House", words: ["future house"] },
  {
    slug: "drum-and-bass",
    name: "Drum & Bass",
    words: ["drum & bass", "drum and bass", "drum n bass", "dnb", "d&b"],
  },
  { slug: "dubstep", name: "Dubstep / Bass", words: ["dubstep", "bass music", "riddim"] },
  { slug: "hardstyle", name: "Hardstyle", words: ["hardstyle", "rawstyle", "qlimax", "defqon"] },
  { slug: "hardcore", name: "Hardcore", words: ["hardcore", "frenchcore", "uptempo"] },
  { slug: "disco", name: "Disco / Nu Disco", words: ["nu disco", "nu-disco", "disco"] },
  {
    slug: "downtempo",
    name: "Downtempo / Chill",
    words: ["downtempo", "chillout", "chill out", "ambient"],
  },
] as const;

export type GenreSlug = (typeof GENRES)[number]["slug"];
export const GENRE_SLUGS = GENRES.map((g) => g.slug) as [GenreSlug, ...GenreSlug[]];
export const MAX_SET_GENRES = 3;

const bySlug = new Map<string, (typeof GENRES)[number]>(GENRES.map((g) => [g.slug, g]));

export function isGenreSlug(value: string): value is GenreSlug {
  return bySlug.has(value);
}

export function genreName(slug: string): string {
  return bySlug.get(slug)?.name ?? slug;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Genres named in a set's title or description ("Trance Session", "Melodic Techno mix"),
 * at most three, in the order they appear. A word inside a longer match counts once:
 * "melodic techno" gives Melodic House & Techno, not Techno as well.
 */
export function detectGenres(text: string): GenreSlug[] {
  const lower = ` ${text.toLowerCase()} `;
  const hits: { slug: GenreSlug; start: number; end: number }[] = [];
  for (const genre of GENRES) {
    for (const word of genre.words) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${escape(word)}(?![\\p{L}\\p{N}])`, "gu");
      for (const m of lower.matchAll(re)) {
        hits.push({ slug: genre.slug, start: m.index, end: m.index + word.length });
      }
    }
  }
  // Longer phrases win over the words inside them.
  hits.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const taken: typeof hits = [];
  for (const hit of hits) {
    if (taken.some((t) => hit.start < t.end && hit.end > t.start)) continue;
    taken.push(hit);
  }
  // In the order they appear in the text.
  const found: GenreSlug[] = [];
  for (const hit of taken.sort((a, b) => a.start - b.start)) {
    if (!found.includes(hit.slug)) found.push(hit.slug);
  }
  return found.slice(0, MAX_SET_GENRES);
}
