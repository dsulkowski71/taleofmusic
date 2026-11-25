/**
 * Structured data for artist and track pages. Only facts stored in the catalogue are used —
 * nothing is guessed (no genres, countries or dates that nobody entered).
 */

export function buildArtistJsonLd(input: {
  url: string;
  name: string;
  aliases: string[];
  sets: { url: string; name: string }[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "MusicGroup",
    "@id": `${input.url}#artist`,
    name: input.name,
    url: input.url,
    ...(input.aliases.length > 0 ? { alternateName: input.aliases } : {}),
    ...(input.sets.length > 0
      ? {
          subjectOf: input.sets.slice(0, 20).map((set) => ({
            "@type": "MusicPlaylist",
            name: set.name,
            url: set.url,
          })),
        }
      : {}),
  };
}

export function buildTrackJsonLd(input: {
  url: string;
  title: string;
  version: string | null;
  artists: { name: string; url: string | null }[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "MusicRecording",
    "@id": `${input.url}#track`,
    name: input.version ? `${input.title} (${input.version})` : input.title,
    url: input.url,
    ...(input.artists.length > 0
      ? {
          byArtist: input.artists.map((artist) => ({
            "@type": "MusicGroup",
            name: artist.name,
            ...(artist.url ? { url: artist.url } : {}),
          })),
        }
      : {}),
  };
}
