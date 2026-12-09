import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Public DJ set pages: SSR, metadata, canonical, JSON-LD, noindex rules, sitemap, redirects.
 * Sets are created through the editor against the disposable test database.
 */
const username = process.env.ADMIN_USERNAME ?? "";
const password = process.env.ADMIN_PASSWORD ?? "";
test.skip(!username || !password || !process.env.DATABASE_URL, "Needs ADMIN_* and DATABASE_URL");
test.describe.configure({ mode: "serial" });
test.use({ httpCredentials: { username, password } });

const run = Date.now();
const richTitle = `Seo Performer ${run} - Seo Club`;
const thinTitle = `Thin Performer ${run} - Thin Club`;

const richTracklist = Array.from(
  { length: 6 },
  (_, i) =>
    `${String(i + 1).padStart(2, "0")}. Seo Artist ${i + 1} - Seo Track ${i + 1} | [0${i}:00](https://www.youtube.com/watch?v=abcDEF12345&t=${i * 60}s)`,
).join("\n");

let richSlug = "";
let thinSlug = "";
let draftSlug = "";

async function createSet(
  page: Page,
  title: string,
  tracklist: string,
  publish: boolean,
): Promise<string> {
  await page.goto("/admin/sets/new");
  await page
    .getByLabel("Link to the set")
    .fill(
      `https://www.mixcloud.com/seo-dj/${encodeURIComponent(title.toLowerCase().replace(/\W+/g, "-"))}/`,
    );
  await page.getByRole("button", { name: "Load details" }).click();
  await page.getByLabel("Paste a tracklist").fill(tracklist);
  await page.getByRole("button", { name: "Add tracks", exact: true }).click();
  await page.getByLabel("Public name").fill(title);
  await page.getByLabel("Performers").fill(title.split(" - ")[0] ?? title);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/admin\/sets\/[0-9a-f-]{36}$/);
  if (publish) {
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByRole("button", { name: "Move back to draft" })).toBeVisible();
  }
  return page.getByLabel("Page address").inputValue();
}

test("prepare sets in the editor", async ({ page }) => {
  richSlug = await createSet(page, richTitle, richTracklist, true);
  await expect(page.getByText("indexed (in the sitemap)")).toBeVisible();

  thinSlug = await createSet(
    page,
    thinTitle,
    "01. Thin A - Thin B | 00:00\n02. Thin C - Thin D | 01:00",
    true,
  );
  await expect(page.getByText("not indexed (noindex)")).toBeVisible();
  await expect(page.getByText(/Thin tracklist: 2 of at least 5/)).toBeVisible();

  draftSlug = await createSet(
    page,
    `Draft Performer ${run} – Draft Club`,
    "01. X - Y | 00:00\n02. Z - W | 01:00",
    false,
  );
  expect(richSlug).toMatch(/^seo-performer-\d+-seo-club$/);
});

test.describe("public pages", () => {
  test.use({ httpCredentials: undefined });

  test("a published set is rendered on the server with correct metadata", async ({
    page,
    browser,
  }) => {
    // Server-rendered: the content is there without JavaScript.
    const noJs = await browser.newContext({ javaScriptEnabled: false });
    const plain = await noJs.newPage();
    const response = await plain.goto(`/sets/${richSlug}`);
    expect(response?.status()).toBe(200);
    await expect(plain.getByRole("heading", { level: 1 })).toHaveText(`${richTitle} Tracklist`);
    await expect(plain.getByText("Seo Artist 3")).toBeVisible();
    await noJs.close();

    await page.goto(`/sets/${richSlug}`);
    await expect(page).toHaveTitle(`Seo Performer ${run} - Seo Club Tracklist`);
    expect(await page.title()).not.toMatch(/taleofmusic/i);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      new RegExp(`/sets/${richSlug}$`),
    );
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^index/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /6 tracks/);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
      "content",
      "music.playlist",
    );
    await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute(
      "content",
      /Tracklist$/,
    );
  });

  test("JSON-LD lists the set's named tracks", async ({ page }) => {
    await page.goto(`/sets/${richSlug}`);
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const data = JSON.parse(blocks[0] ?? "[]") as Record<string, unknown>[];
    expect(data.map((d) => d["@type"])).toEqual(["MusicPlaylist", "BreadcrumbList"]);
    expect(data[0]).toHaveProperty("track");
    expect((data[0] as { numTracks?: number }).numTracks).toBeGreaterThan(0);
    expect(data[0]).toMatchObject({ byArtist: [{ name: `Seo Performer ${run}` }] });
  });

  test("the tracklist says it is not verified, and the player loads only on click", async ({
    page,
  }) => {
    await page.goto(`/sets/${richSlug}`);
    await expect(page.getByText("This tracklist hasn't been fully verified yet")).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
    await page.getByRole("button", { name: "Play on Mixcloud" }).click();
    await expect(page.locator("iframe")).toHaveAttribute(
      "src",
      /^https:\/\/www\.mixcloud\.com\/widget\/iframe\//,
    );
  });

  test("Play in a list opens the set and starts the player at the top", async ({ page }) => {
    await page.goto("/sets");
    await page.getByRole("link", { name: `Play ${thinTitle}` }).click();
    await expect(page).toHaveURL(/\/sets\/.+\?play=1$/);
    const player = page.getByRole("region", { name: "Player" });
    await expect(player.locator("iframe")).toHaveAttribute("src", /autoplay=1/);
  });

  test("thin sets are public but noindex and out of the sitemap; drafts are not found", async ({
    page,
    request,
  }) => {
    await page.goto(`/sets/${thinSlug}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /follow/);

    const draft = await request.get(`/sets/${draftSlug}`);
    expect(draft.status()).toBe(404);

    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain(`/sets/${richSlug}<`);
    expect(sitemap).not.toContain(`/sets/${thinSlug}<`);
    expect(sitemap).not.toContain(`/sets/${draftSlug}<`);
    expect(sitemap).toContain("/sets<");
  });

  test("the set list shows published sets only", async ({ page }) => {
    await page.goto("/sets");
    await expect(page.getByRole("link", { name: richTitle, exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: thinTitle, exact: true })).toBeVisible();
    await expect(page.getByText(`Draft Performer ${run}`)).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^index/);
  });

  test("set pages have no serious accessibility issues", async ({ page }) => {
    await page.goto(`/sets/${richSlug}`);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    const serious = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    await page.screenshot({ path: "test-results/screens/desktop-set-page.png", fullPage: true });
  });
});

test("changing the address keeps the old one as a permanent redirect", async ({
  page,
  request,
}) => {
  await page.goto(`/admin/sets?q=${encodeURIComponent(richTitle)}`);
  await page.getByRole("link", { name: richTitle, exact: true }).click();
  const newSlug = `${richSlug}-renamed`;
  await page.getByLabel("Page address").fill(newSlug);
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText(`now redirects to /sets/${newSlug}`)).toBeVisible();

  const old = await request.get(`/sets/${richSlug}`, { maxRedirects: 0 });
  expect([301, 308]).toContain(old.status());
  expect(old.headers()["location"]).toContain(`/sets/${newSlug}`);
  const fresh = await request.get(`/sets/${newSlug}`);
  expect(fresh.status()).toBe(200);
});
