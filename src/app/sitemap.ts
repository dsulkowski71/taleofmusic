import type { MetadataRoute } from "next";
import { isDatabaseConfigured } from "@/config/env.server";
import { absoluteUrl } from "@/lib/seo/metadata";
import { listIndexableArtists } from "@/server/catalog/artists";
import { listIndexableTracks } from "@/server/catalog/tracks";
import { getDb } from "@/server/db/client";
import { listIndexableSets } from "@/server/sets/public-sets";

// Built per request from the database (never at build time, when the database isn't reachable).
export const dynamic = "force-dynamic";

/**
 * Only indexable pages: the home page and published set, artist and track pages that passed
 * the quality checks.
 * Drafts, unlisted, thin, merged (duplicate) pages and empty sections are left out.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
  ];
  if (!isDatabaseConfigured()) return entries;

  const sections = [
    { path: "/sets", load: listIndexableSets, priority: 0.7 },
    { path: "/artists", load: listIndexableArtists, priority: 0.6 },
    { path: "/tracks", load: listIndexableTracks, priority: 0.5 },
  ] as const;
  for (const section of sections) {
    try {
      const pages = await section.load(getDb());
      if (pages.length === 0) continue;
      entries.push({ url: absoluteUrl(section.path), changeFrequency: "daily", priority: 0.8 });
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
  return entries;
}
