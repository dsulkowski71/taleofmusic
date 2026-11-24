import { publicEnv } from "@/config/env";

/**
 * Static site identity. Brand name is used in UI and Open Graph `siteName`,
 * but never appended to SEO <title> tags (project SEO rule).
 */
export const siteConfig = {
  name: "TALEOFMUSIC",
  domain: "taleofmusic.com",
  url: publicEnv.NEXT_PUBLIC_SITE_URL,
  defaultTitle: "DJ Sets, Tracklists & Electronic Music Events",
  description:
    "Discover DJ sets and full tracklists from clubs and festivals around the world. Find tracks, artists, festivals and electronic music events.",
  locale: "en_US",
} as const;
