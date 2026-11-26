import { SITEMAP_CHUNK, XML_HEADERS, sitemapEntries, urlsetXml } from "@/server/seo/sitemap";

export const dynamic = "force-dynamic";

/** One part of a split sitemap: /sitemaps/1.xml, /sitemaps/2.xml… */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const match = /^(\d{1,4})\.xml$/.exec((await params).file);
  const part = match ? Number(match[1]) : 0;
  const entries = await sitemapEntries();
  const chunk = entries.slice((part - 1) * SITEMAP_CHUNK, part * SITEMAP_CHUNK);
  if (part < 1 || chunk.length === 0) return new Response("Not found", { status: 404 });
  return new Response(urlsetXml(chunk), { headers: XML_HEADERS });
}
