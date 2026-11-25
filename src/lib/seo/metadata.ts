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
  ogType?: "website" | "music.playlist" | "music.song" | "profile";
};

type OpenGraphBase = {
  url: string;
  title: string;
  description: string;
  siteName: string;
  locale: string;
  images?: { url: string; alt: string }[];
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
}: BuildMetadataInput): Metadata {
  const url = absoluteUrl(path);
  const images = image ? [{ url: image.url, alt: image.alt }] : undefined;

  const openGraphBase: OpenGraphBase = {
    url,
    title,
    description,
    siteName: siteConfig.name,
    locale: siteConfig.locale,
    ...(images ? { images } : {}),
  };

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: openGraphFor(ogType, openGraphBase),
    twitter: {
      card: images ? "summary_large_image" : "summary",
      title,
      description,
      ...(images ? { images: images.map((i) => i.url) } : {}),
    },
    robots:
      noIndex || !siteIndexable()
        ? { index: false, follow: follow ?? false }
        : { index: true, follow: true },
  };
}
