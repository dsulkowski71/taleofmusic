import type { MetadataRoute } from "next";
import { isDatabaseConfigured } from "@/config/env.server";
import { absoluteUrl } from "@/lib/seo/metadata";
import { getDb } from "@/server/db/client";
import { listIndexableSets } from "@/server/sets/public-sets";

// Built per request from the database (never at build time, when the database isn't reachable).
export const dynamic = "force-dynamic";

/**
 * Only indexable pages: the home page and published set pages that passed the quality checks.
 * Drafts, unlisted, thin, merged (duplicate) pages and empty sections are left out.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
  ];
  if (!isDatabaseConfigured()) return entries;

  try {
    const sets = await listIndexableSets(getDb());
    if (sets.length > 0) {
      entries.push({ url: absoluteUrl("/sets"), changeFrequency: "daily", priority: 0.8 });
      for (const set of sets) {
        entries.push({
          url: absoluteUrl(`/sets/${set.slug}`),
          lastModified: set.updatedAt,
          priority: 0.7,
        });
      }
    }
  } catch (error) {
    // A database problem must not break the sitemap: serve the static part.
    console.error("[sitemap] could not load sets", error);
  }
  return entries;
}
