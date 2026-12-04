import type { Metadata } from "next";
import { siteConfig } from "@/config/site";

type BuildMetadataInput = {
  /** Page title without the brand name (project SEO rule: never append the brand to titles). */
  title: string;
  description: string;
  /** Path starting with "/", used for the canonical URL. */
  path: string;
  /** Set to true for pages that must not appear in search results. */
  noIndex?: boolean;
  /** Let crawlers follow links on a noindex page (default: false). */
  follow?: boolean;
  /** Absolute https image (only allowed thumbnails). */
  image?: { url: string; alt: string } | null;
  ogType?: "website" | "music.playlist" | "music.song" | "profile" | "article";
  /** Small line above the title on the share picture ("DJ set", "Track"…). */
  shareKicker?: string;
};

/** Share picture for Facebook & co.: always 1200×630, with the video frame when there is one. */
export function shareImageUrl(title: string, kicker?: string, image?: string | null): string {
  const params = new URLSearchParams({ t: title });
  if (kicker) params.set("k", kicker);
  const video = image ? /i\.ytimg\.com\/vi(?:_webp)?\/([\w-]{11})\//.exec(image)?.[1] : undefined;
  if (video) params.set("v", video);
  return absoluteUrl(`/og?${params.toString()}`);
}

type OpenGraphBase = {
  url: string;
  title: string;
  description: string;
  siteName: string;
  locale: string;
  images?: { url: string; alt: string; width?: number; height?: number }[];
};

/** Open Graph object for one page type (the union needs a literal `type` per branch). */
function openGraphFor(
  type: NonNullable<BuildMetadataInput["ogType"]>,
  base: OpenGraphBase,
): Metadata["openGraph"] {
  switch (type) {
    case "music.playlist":
      return { ...base, type: "music.playlist" };
    case "music.song":
      return { ...base, type: "music.song" };
    case "profile":
      return { ...base, type: "profile" };
    case "article":
      return { ...base, type: "article" };
    default:
      return { ...base, type: "website" };
  }
}

/**
 * SITE_INDEXABLE=false (server environment) keeps every page out of search engines, e.g. for a
 * test run before launch. Read directly from the environment so this file stays usable anywhere.
 */
function siteIndexable(): boolean {
  return process.env.SITE_INDEXABLE !== "false";
}

/** Builds an absolute URL for a site path. */
export function absoluteUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return normalizedPath === "/" ? siteConfig.url : `${siteConfig.url}${normalizedPath}`;
}

/** Consistent page metadata: title, description, canonical URL, Open Graph and Twitter. */
export function buildMetadata({
  title,
  description,
  path,
  noIndex = false,
  follow,
  image,
  ogType = "website",
  shareKicker,
}: BuildMetadataInput): Metadata {
  const url = absoluteUrl(path);
  // Our own uploaded photos (news) are shared as they are; anything else gets the 1200×630 card.
  const ownPhoto = image?.url && /\/media\/[\w-]+\.(?:jpg|png|webp|gif)$/.test(image.url);
  const images =
    ownPhoto && image
      ? [{ url: image.url, alt: image.alt || title }]
      : [
          {
            url: shareImageUrl(title, shareKicker, image?.url),
            alt: image?.alt ?? title,
            width: 1200,
            height: 630,
          },
        ];

  const openGraphBase: OpenGraphBase = {
    url,
    title,
    description,
    siteName: siteConfig.name,
    locale: siteConfig.locale,
    images,
  };

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: openGraphFor(ogType, openGraphBase),
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: images.map((i) => i.url),
    },
    robots:
      noIndex || !siteIndexable()
        ? { index: false, follow: follow ?? false }
        : { index: true, follow: true },
  };
}
