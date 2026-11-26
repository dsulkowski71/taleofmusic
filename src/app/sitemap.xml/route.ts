import {
  SITEMAP_CHUNK,
  XML_HEADERS,
  sitemapEntries,
  sitemapIndexXml,
  urlsetXml,
} from "@/server/seo/sitemap";

// Built per request from the database (never at build time, when the database isn't reachable).
export const dynamic = "force-dynamic";

/** All indexable addresses — or, once there are too many for one file, an index of parts. */
export async function GET() {
  const entries = await sitemapEntries();
  const body =
    entries.length <= SITEMAP_CHUNK
      ? urlsetXml(entries)
      : sitemapIndexXml(Math.ceil(entries.length / SITEMAP_CHUNK));
  return new Response(body, { headers: XML_HEADERS });
}
