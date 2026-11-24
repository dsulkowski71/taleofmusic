import { describe, expect, it } from "vitest";
import { siteConfig } from "@/config/site";
import { absoluteUrl, buildMetadata } from "@/lib/seo/metadata";

describe("absoluteUrl", () => {
  it("builds absolute URLs from paths", () => {
    expect(absoluteUrl("/")).toBe(siteConfig.url);
    expect(absoluteUrl("/artists")).toBe(`${siteConfig.url}/artists`);
    expect(absoluteUrl("artists")).toBe(`${siteConfig.url}/artists`);
  });
});

describe("buildMetadata", () => {
  const metadata = buildMetadata({
    title: "Amelie Lens – Awakenings Amsterdam 2025",
    description: "Full tracklist.",
    path: "/sets/amelie-lens-awakenings-2025",
  });

  it("never adds the brand name to the title", () => {
    expect(metadata.title).toBe("Amelie Lens – Awakenings Amsterdam 2025");
    expect(String(metadata.title)).not.toMatch(/taleofmusic/i);
  });

  it("sets the canonical URL", () => {
    expect(metadata.alternates?.canonical).toBe(
      `${siteConfig.url}/sets/amelie-lens-awakenings-2025`,
    );
  });

  it("supports noindex pages", () => {
    const hidden = buildMetadata({
      title: "Search",
      description: "x",
      path: "/search",
      noIndex: true,
    });
    expect(hidden.robots).toEqual({ index: false, follow: false });
  });
});
