import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo/metadata";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/account", "/moderation"] },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
