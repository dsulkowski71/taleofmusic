import { test } from "@playwright/test";

/**
 * Saves screenshots of key pages for visual review (uploaded as a CI artifact).
 * Not a pixel-comparison test — it fails only if a page cannot be rendered.
 */
const pages = [
  { name: "home", path: "/" },
  { name: "sets", path: "/sets" },
  { name: "charts", path: "/charts" },
  { name: "search-results", path: "/search?q=closing%20set" },
  {
    name: "add-set",
    path: `/sets/new?url=${encodeURIComponent("https://soundcloud.com/some-dj/some-set")}`,
  },
  { name: "not-found", path: "/this-page-does-not-exist" },
];

const viewports = [
  { name: "desktop", width: 1280, height: 900 },
  { name: "mobile", width: 375, height: 812 },
];

for (const viewport of viewports) {
  test.describe(`screenshots ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    for (const { name, path } of pages) {
      test(`${name}`, async ({ page }) => {
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({
          path: `test-results/screens/${viewport.name}-${name}.png`,
          fullPage: true,
        });
      });
    }
  });
}
