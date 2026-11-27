/**
 * Music genres. Sets carry up to three; artists and tracks take theirs from the sets they
 * appear in, so nothing has to be kept up to date by hand. The list lives in code: a genre
 * is added here, never typed freely.
 */
export const GENRES = [
  // Trance
  { slug: "trance", name: "Trance", parent: null, words: ["trance"] },
  {
    slug: "uplifting-trance",
    name: "Uplifting Trance",
    parent: "trance",
    words: ["uplifting trance", "uplifting"],
  },
  {
    slug: "progressive-trance",
    name: "Progressive Trance",
    parent: "trance",
    words: ["progressive trance"],
  },
  { slug: "vocal-trance", name: "Vocal Trance", parent: "trance", words: ["vocal trance"] },
  {
    slug: "tech-trance",
    name: "Tech Trance",
    parent: "trance",
    words: ["tech trance", "tech-trance"],
  },
  {
    slug: "classic-trance",
    name: "Classic Trance",
    parent: "trance",
    words: ["classic trance", "trance classics"],
  },
  // Psytrance
  {
    slug: "psytrance",
    name: "Psytrance",
    parent: null,
    words: ["psytrance", "psy-trance", "psy trance", "goa"],
  },
  { slug: "full-on", name: "Full-On", parent: "psytrance", words: ["full-on", "full on psy"] },
  {
    slug: "progressive-psytrance",
    name: "Progressive Psytrance",
    parent: "psytrance",
    words: ["progressive psytrance", "progressive psy"],
  },
  {
    slug: "dark-psy",
    name: "Dark Psy / Forest",
    parent: "psytrance",
    words: ["dark psy", "darkpsy", "forest psy"],
  },
  // House
  { slug: "house", name: "House", parent: null, words: ["house"] },
  { slug: "deep-house", name: "Deep House", parent: "house", words: ["deep house"] },
  {
    slug: "progressive-house",
    name: "Progressive House",
    parent: "house",
    words: ["progressive house", "progressive"],
  },
  { slug: "tech-house", name: "Tech House", parent: "house", words: ["tech house", "tech-house"] },
  { slug: "afro-house", name: "Afro House", parent: "house", words: ["afro house", "afro-house"] },
  { slug: "organic-house", name: "Organic House", parent: "house", words: ["organic house"] },
  { slug: "soulful-house", name: "Soulful House", parent: "house", words: ["soulful house"] },
  { slug: "future-house", name: "Future House", parent: "house", words: ["future house"] },
  {
    slug: "electro-house",
    name: "Electro House",
    parent: "house",
    words: ["electro house", "electro"],
  },
  {
    slug: "big-room",
    name: "Big Room / Mainstage",
    parent: "house",
    words: ["big room", "bigroom", "mainstage", "main stage"],
  },
  {
    slug: "disco",
    name: "Disco / Nu Disco",
    parent: "house",
    words: ["nu disco", "nu-disco", "disco house", "disco"],
  },
  // Melodic
  {
    slug: "melodic-house-techno",
    name: "Melodic House & Techno",
    parent: null,
    words: ["melodic house", "melodic techno", "afterlife"],
  },
  // Techno
  { slug: "techno", name: "Techno", parent: null, words: ["techno"] },
  {
    slug: "peak-time-techno",
    name: "Peak Time Techno",
    parent: "techno",
    words: ["peak time techno", "peak-time techno"],
  },
  {
    slug: "hypnotic-techno",
    name: "Hypnotic Techno",
    parent: "techno",
    words: ["hypnotic techno"],
  },
  {
    slug: "industrial-techno",
    name: "Industrial Techno",
    parent: "techno",
    words: ["industrial techno"],
  },
  {
    slug: "hard-techno",
    name: "Hard Techno",
    parent: "techno",
    words: ["hard techno", "hardtechno"],
  },
  { slug: "schranz", name: "Schranz", parent: "techno", words: ["schranz"] },
  { slug: "acid-techno", name: "Acid Techno", parent: "techno", words: ["acid techno"] },
  {
    slug: "minimal",
    name: "Minimal / Deep Tech",
    parent: "techno",
    words: ["minimal", "deep tech"],
  },
  // Hardstyle
  { slug: "hardstyle", name: "Hardstyle", parent: null, words: ["hardstyle", "qlimax", "defqon"] },
  {
    slug: "euphoric-hardstyle",
    name: "Euphoric Hardstyle",
    parent: "hardstyle",
    words: ["euphoric hardstyle"],
  },
  {
    slug: "rawstyle",
    name: "Rawstyle",
    parent: "hardstyle",
    words: ["rawstyle", "raw hardstyle", "xtra raw"],
  },
  {
    slug: "hard-dance",
    name: "Hard Dance",
    parent: "hardstyle",
    words: ["hard dance", "harddance"],
  },
  // Hardcore
  { slug: "hardcore", name: "Hardcore", parent: null, words: ["hardcore", "gabber"] },
  { slug: "uptempo", name: "Uptempo", parent: "hardcore", words: ["uptempo"] },
  { slug: "frenchcore", name: "Frenchcore", parent: "hardcore", words: ["frenchcore"] },
  {
    slug: "industrial-hardcore",
    name: "Industrial Hardcore",
    parent: "hardcore",
    words: ["industrial hardcore"],
  },
  // Drum & Bass
  {
    slug: "drum-and-bass",
    name: "Drum & Bass",
    parent: null,
    words: ["drum & bass", "drum and bass", "drum n bass", "dnb", "d&b"],
  },
  {
    slug: "liquid-dnb",
    name: "Liquid DnB",
    parent: "drum-and-bass",
    words: ["liquid dnb", "liquid drum and bass", "liquid drum & bass", "liquid funk"],
  },
  { slug: "neurofunk", name: "Neurofunk", parent: "drum-and-bass", words: ["neurofunk"] },
  {
    slug: "jump-up",
    name: "Jump Up",
    parent: "drum-and-bass",
    words: ["jump up", "jump-up", "jumpup"],
  },
  { slug: "jungle", name: "Jungle", parent: "drum-and-bass", words: ["jungle"] },
  // Bass music
  {
    slug: "dubstep",
    name: "Dubstep / Bass",
    parent: null,
    words: ["dubstep", "bass music", "riddim"],
  },
  { slug: "bass-house", name: "Bass House", parent: "dubstep", words: ["bass house"] },
  { slug: "future-bass", name: "Future Bass", parent: "dubstep", words: ["future bass"] },
  { slug: "uk-garage", name: "UK Garage", parent: "dubstep", words: ["uk garage", "ukg"] },
  // Chill
  {
    slug: "downtempo",
    name: "Downtempo / Chill",
    parent: null,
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

/** A main genre and its subgenres ("techno" → techno, hard-techno, schranz…); a subgenre alone. */
export function genreFamily(slug: string): string[] {
  return [slug, ...GENRES.filter((g) => g.parent === slug).map((g) => g.slug)];
}

export function genreParent(slug: string): string | null {
  return bySlug.get(slug)?.parent ?? null;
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
