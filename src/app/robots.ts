import type { MetadataRoute } from "next";
import { serverEnv } from "@/config/env.server";
import { absoluteUrl } from "@/lib/seo/metadata";

// Read at request time: SITE_INDEXABLE can switch the whole site off for search engines.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (!serverEnv.SITE_INDEXABLE) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/admin", "/account", "/moderation", "/auth/"],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
