import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const sections = [
  { name: "Discover", path: "/discover" },
  { name: "DJ Sets", path: "/sets" },
  { name: "Artists", path: "/artists" },
  { name: "Festivals", path: "/festivals" },
  { name: "Tracks", path: "/tracks" },
  { name: "ID Hunter", path: "/id-hunter" },
];

const allPages = [
  "/",
  ...sections.map((s) => s.path),
  "/charts",
  "/search",
  "/search?q=test",
  "/sets/new",
];

test.describe("desktop navigation", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("every main section is reachable and marked as current", async ({ page }) => {
    for (const section of sections) {
      await page.goto("/");
      const nav = page.getByRole("navigation", { name: "Main" });
      await nav.getByRole("link", { name: section.name, exact: true }).click();
      await expect(page).toHaveURL(section.path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(nav.getByRole("link", { name: section.name, exact: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
    }
  });

  test("skip link is the first focusable element and jumps to content", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main-content$/);
  });
});

test.describe("mobile navigation", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("menu works with the keyboard", async ({ page }) => {
    await page.goto("/");
    const button = page.getByRole("button", { name: "Open menu" });
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Close menu" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    const menu = page.getByRole("navigation", { name: "Main" });
    await expect(menu.getByRole("link", { name: "ID Hunter", exact: true })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();
    await expect(menu).toBeHidden();
  });

  test("menu closes after choosing a section", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Artists", exact: true })
      .click();
    await expect(page).toHaveURL("/artists");
    await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  test("pages fit the screen without horizontal scrolling", async ({ page }) => {
    for (const path of allPages) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(0);
    }
  });
});

test.describe("search and add a set", () => {
  test("text search goes to the results page", async ({ page }) => {
    await page.goto("/");
    const input = page.getByRole("combobox", { name: "Search or paste a link" });
    await input.fill("closing set");
    await expect(page.getByRole("button", { name: "Search", exact: true })).toBeVisible();
    await input.press("Enter");
    await expect(page).toHaveURL("/search?q=closing%20set");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("closing set");
    await expect(page.getByRole("heading", { name: /Nothing found/ })).toBeVisible();
  });

  test("pasting a set link switches to adding the set", async ({ page }) => {
    await page.goto("/");
    const input = page.getByRole("combobox", { name: "Search or paste a link" });
    await input.fill("https://soundcloud.com/some-dj/some-set");
    await expect(page.getByRole("button", { name: "Add this set" })).toBeVisible();
    await expect(page.getByText(/SoundCloud link — press Enter/)).toBeVisible();
    await input.press("Enter");
    await expect(page).toHaveURL(/\/sets\/new\?url=/);
    await expect(page.getByRole("heading", { name: "SoundCloud link recognised" })).toBeVisible();
  });

  test("unsupported links show a clear error", async ({ page }) => {
    await page.goto("/");
    const input = page.getByRole("combobox", { name: "Search or paste a link" });
    await input.fill("https://example.com/a/b");
    await input.press("Enter");
    await expect(
      page.getByRole("alert").filter({ hasText: "Only YouTube, SoundCloud and Mixcloud" }),
    ).toBeVisible();
    await expect(page).toHaveURL("/");
  });

  test("server rejects unsupported links passed in the address", async ({ page }) => {
    await page.goto(`/sets/new?url=${encodeURIComponent("https://example.com/a/b")}`);
    await expect(
      page.getByRole("alert").filter({ hasText: "isn't from YouTube, SoundCloud or Mixcloud" }),
    ).toBeVisible();
  });

  test("search works without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    await page.getByRole("combobox", { name: "Search or paste a link" }).fill("no js");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page).toHaveURL("/search?q=no+js");
    await context.close();
  });
});

test.describe("SEO of empty pages", () => {
  test("empty sections and search are noindex and not in the sitemap", async ({
    page,
    request,
  }) => {
    // /sets is excluded here: it becomes indexable once a set page is (tested in sets.spec.ts).
    // Sets, artists and tracks get content from other specs; their indexing is tested there.
    const contentSections = new Set(["/sets", "/artists", "/tracks", "/festivals"]);
    const emptySections = sections.filter((s) => !contentSections.has(s.path));
    for (const path of [...emptySections.map((s) => s.path), "/search", "/sets/new"]) {
      await page.goto(path);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    }
    const sitemap = await (await request.get("/sitemap.xml")).text();
    for (const section of emptySections) expect(sitemap).not.toContain(`${section.path}<`);
  });
});

test.describe("accessibility", () => {
  for (const path of allPages) {
    test(`no serious accessibility issues on ${path}`, async ({ page }) => {
      await page.goto(path);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const serious = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(
        serious.map(
          (v) =>
            `${v.id}: ${v.help} — ${v.nodes
              .slice(0, 3)
              .map(
                (n) => `${n.target.join(" ")} (${n.failureSummary?.split("\n")[1]?.trim() ?? ""})`,
              )
              .join("; ")}`,
        ),
      ).toEqual([]);
    });
  }
});
