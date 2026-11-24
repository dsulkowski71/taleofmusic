import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo/metadata";

/** Static pages only for now. Module pages (DJ sets, artists, events) will be added from the database. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 }];
}
