import "server-only";
import type { MetadataRoute } from "next";
import { listIndexableNews } from "@/server/news/news";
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
import { listShows, MIN_EPISODES_FOR_SHOW } from "@/server/catalog/radio-shows";
import { listIndexableSets } from "@/server/sets/public-sets";

/** One sitemap file holds at most 50,000 addresses; we split well before that. */
export const SITEMAP_CHUNK = 40_000;

/**
 * Only indexable pages: the home page and published set, artist, track, festival, edition,
 * event, venue and genre pages that passed the quality checks.
 * Drafts, unlisted, thin, merged (duplicate) pages and empty sections are left out.
 */
export async function sitemapEntries(): Promise<MetadataRoute.Sitemap> {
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
    { path: "/news", load: listIndexableNews, priority: 0.6, listPage: true },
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
  try {
    const shows = (await listShows(getDb())).filter((s) => s.episodes >= MIN_EPISODES_FOR_SHOW);
    if (shows.length > 0) {
      entries.push({ url: absoluteUrl("/shows"), changeFrequency: "daily", priority: 0.7 });
      for (const show of shows) {
        entries.push({ url: absoluteUrl(`/shows/${show.slug}`), priority: 0.6 });
      }
    }
  } catch (error) {
    console.error("[sitemap] could not load /shows", error);
  }
  return entries;
}

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function urlsetXml(entries: MetadataRoute.Sitemap): string {
  const urls = entries
    .map((entry) => {
      const lastmod =
        entry.lastModified instanceof Date
          ? `<lastmod>${entry.lastModified.toISOString()}</lastmod>`
          : entry.lastModified
            ? `<lastmod>${escapeXml(String(entry.lastModified))}</lastmod>`
            : "";
      const freq = entry.changeFrequency ? `<changefreq>${entry.changeFrequency}</changefreq>` : "";
      const priority = entry.priority !== undefined ? `<priority>${entry.priority}</priority>` : "";
      return `<url><loc>${escapeXml(entry.url)}</loc>${lastmod}${freq}${priority}</url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function sitemapIndexXml(files: number): string {
  const items = Array.from(
    { length: files },
    (_, index) => `<sitemap><loc>${absoluteUrl(`/sitemaps/${index + 1}.xml`)}</loc></sitemap>`,
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</sitemapindex>\n`;
}

export const XML_HEADERS = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, max-age=3600",
};
