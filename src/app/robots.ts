import type { MetadataRoute } from "next";
import { serverEnv } from "@/config/env.server";
import { absoluteUrl } from "@/lib/seo/metadata";

// Read at request time: SITE_INDEXABLE can switch the whole site off for search engines.
export const dynamic = "force-dynamic";

/** Link-preview bots (Facebook, X, LinkedIn, Slack…): always allowed, so shared links show a picture. */
const PREVIEW_BOTS = [
  "facebookexternalhit",
  "Facebot",
  "meta-externalagent",
  "Twitterbot",
  "LinkedInBot",
  "Slackbot",
  "Discordbot",
  "TelegramBot",
  "WhatsApp",
  "Pinterestbot",
];
const previewRule = { userAgent: PREVIEW_BOTS, allow: "/", disallow: ["/api/", "/admin"] };

export default function robots(): MetadataRoute.Robots {
  if (!serverEnv.SITE_INDEXABLE) {
    return { rules: [previewRule, { userAgent: "*", disallow: "/" }] };
  }
  return {
    rules: [
      previewRule,
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/admin", "/account", "/moderation", "/auth/"],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
