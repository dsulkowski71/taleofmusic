import type { MetadataRoute } from "next";
import { isDatabaseConfigured } from "@/config/env.server";
import { absoluteUrl } from "@/lib/seo/metadata";
import { listIndexableArtists } from "@/server/catalog/artists";
import {
  listIndexableEditions,
  listIndexableEvents,
  listIndexableFestivals,
  listIndexableVenues,
} from "@/server/catalog/occasion-pages";
import { listIndexableTracks } from "@/server/catalog/tracks";
import { getDb } from "@/server/db/client";
import { genreCounts } from "@/server/genres/genres";
import { listIndexableSets } from "@/server/sets/public-sets";

// Built per request from the database (never at build time, when the database isn't reachable).
export const dynamic = "force-dynamic";

/**
 * Only indexable pages: the home page and published set, artist, track, festival, edition and
 * event pages that passed the quality checks.
 * Drafts, unlisted, thin, merged (duplicate) pages and empty sections are left out.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
  ];
  if (!isDatabaseConfigured()) return entries;

  const sections = [
    { path: "/sets", load: listIndexableSets, priority: 0.7, listPage: true },
    { path: "/artists", load: listIndexableArtists, priority: 0.6, listPage: true },
    { path: "/tracks", load: listIndexableTracks, priority: 0.5, listPage: true },
    { path: "/festivals", load: listIndexableFestivals, priority: 0.6, listPage: true },
    // Editions live under their festival; the list page is already covered above.
    { path: "/festivals", load: listIndexableEditions, priority: 0.6, listPage: false },
    { path: "/events", load: listIndexableEvents, priority: 0.5, listPage: true },
    // Venues have no list page yet.
    { path: "/venues", load: listIndexableVenues, priority: 0.4, listPage: false },
  ] as const;
  for (const section of sections) {
    try {
      const pages = await section.load(getDb());
      if (pages.length === 0) continue;
      if (section.listPage) {
        entries.push({ url: absoluteUrl(section.path), changeFrequency: "daily", priority: 0.8 });
      }
      for (const page of pages) {
        entries.push({
          url: absoluteUrl(`${section.path}/${page.slug}`),
          lastModified: page.updatedAt,
          priority: section.priority,
        });
      }
    } catch (error) {
      // A database problem must not break the sitemap: serve what loaded.
      console.error(`[sitemap] could not load ${section.path}`, error);
    }
  }
  try {
    const genres = await genreCounts(getDb());
    if (genres.length > 0) {
      entries.push({ url: absoluteUrl("/genres"), changeFrequency: "daily", priority: 0.7 });
      for (const genre of genres) {
        entries.push({ url: absoluteUrl(`/genres/${genre.slug}`), priority: 0.6 });
      }
    }
  } catch (error) {
    console.error("[sitemap] could not load /genres", error);
  }
  return entries;
}
