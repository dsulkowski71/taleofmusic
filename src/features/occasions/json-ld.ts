/**
 * Structured data for festival, edition and event pages — only stored, confirmed facts.
 * No start dates or locations are added unless they were entered.
 */

type Place = { name: string; city: string | null; countryCode: string | null } | null;

function placeLd(place: Place) {
  if (!place) return {};
  const address =
    place.city || place.countryCode
      ? {
          address: {
            "@type": "PostalAddress",
            ...(place.city ? { addressLocality: place.city } : {}),
            ...(place.countryCode ? { addressCountry: place.countryCode } : {}),
          },
        }
      : {};
  return { location: { "@type": "Place", name: place.name, ...address } };
}

function performersLd(sets: { performers: { name: string }[] }[]) {
  const names = [...new Set(sets.flatMap((s) => s.performers.map((p) => p.name)))];
  return names.length > 0
    ? { performer: names.slice(0, 50).map((name) => ({ "@type": "MusicGroup", name })) }
    : {};
}

/**
 * Google's event listings require a start date and a place: without both confirmed, no Event data
 * is emitted (a half-filled Event shows up as an error in Search Console).
 */
export function buildOccasionEventJsonLd(input: {
  type: "Festival" | "MusicEvent";
  url: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  place: Place;
  sets: { performers: { name: string }[] }[];
}): Record<string, unknown> | null {
  if (!input.startDate || !input.place) return null;
  return {
    "@context": "https://schema.org",
    "@type": input.type,
    name: input.name,
    url: input.url,
    startDate: input.startDate,
    ...(input.endDate ? { endDate: input.endDate } : {}),
    eventStatus: "https://schema.org/EventScheduled",
    ...placeLd(input.place),
    ...performersLd(input.sets),
  };
}

export function buildBreadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}
