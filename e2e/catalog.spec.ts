import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Artist and track pages: verified rows → track page, performer → artist page, aliases,
 * and the manual review queue for possible duplicates. Disposable test database only.
 */
const username = process.env.ADMIN_USERNAME ?? "";
const password = process.env.ADMIN_PASSWORD ?? "";
test.skip(!username || !password || !process.env.DATABASE_URL, "Needs ADMIN_* and DATABASE_URL");
test.describe.configure({ mode: "serial" });
test.use({ httpCredentials: { username, password } });

const run = Date.now();
const dj = `Catalog DJ ${run}`;
const djTypo = `Catalog DJs ${run}`;
const producer = `Catalog Producer ${run}`;
const trackTitle = `Catalog Anthem ${run}`;

const tracklist = [
  `01. ${producer} - ${trackTitle} | 00:00`,
  ...Array.from(
    { length: 5 },
    (_, i) => `0${i + 2}. Catalog Other ${i} - Catalog Tune ${i} | 0${i + 1}:00`,
  ),
].join("\n");

let setSlug = "";
let artistSlug = "";
let typoSlug = "";

async function createSet(page: Page, performer: string, verifyFirst: boolean): Promise<string> {
  await page.goto("/admin/sets/new");
  await page
    .getByLabel("Link to the set")
    .fill(
      `https://www.mixcloud.com/catalog-dj/${encodeURIComponent(performer.toLowerCase().replace(/\W+/g, "-"))}/`,
    );
  await page.getByRole("button", { name: "Load details" }).click();
  await page.getByLabel("Paste a tracklist").fill(tracklist);
  await page.getByRole("button", { name: "Add tracks", exact: true }).click();
  await page.getByLabel("Public name").fill(`${performer} – Catalog Club`);
  await page.getByLabel("Performers").fill(performer);
  if (verifyFirst) await page.getByLabel("Verified track").first().check();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/admin\/sets\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("button", { name: "Move back to draft" })).toBeVisible();
  // After reload the verified row stays verified.
  await page.reload();
  if (verifyFirst) await expect(page.getByLabel("Verified track").first()).toBeChecked();
  return page.getByLabel("Page address").inputValue();
}

test("prepare a set with a verified track", async ({ page }) => {
  setSlug = await createSet(page, dj, true);
  expect(setSlug).toBeTruthy();
});

test.describe("public pages", () => {
  test.use({ httpCredentials: undefined });

  test("a verified row links to its track page", async ({ page }) => {
    await page.goto(`/sets/${setSlug}`);
    const row = page.getByRole("listitem").filter({ hasText: trackTitle });
    await expect(row.getByText("Verified")).toBeVisible();
    await row.getByRole("link", { name: trackTitle }).click();
    await expect(page).toHaveURL(/\/tracks\/[a-z0-9-]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(trackTitle);
    await expect(page.getByRole("link", { name: producer })).toBeVisible();
    // One published set only: public but not indexed.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
    await expect(page).toHaveTitle(`${producer} ${trackTitle}`);
  });

  test("the performer has an indexable artist page", async ({ page }) => {
    await page.goto(`/sets/${setSlug}`);
    await page.getByRole("link", { name: dj, exact: true }).click();
    await expect(page).toHaveURL(/^https?:\/\/[^/]+\/artists\/[a-z0-9-]+$/);
    artistSlug = new URL(page.url()).pathname.split("/").pop() ?? "";
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(dj);
    await expect(page).toHaveTitle(`${dj} DJ Sets & Tracklists`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^index/);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "profile");
    const jsonLd = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').textContent()) ?? "[]",
    ) as Record<string, unknown>[];
    expect(jsonLd).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ "@type": "MusicGroup", name: dj }),
        expect.objectContaining({ "@type": "BreadcrumbList" }),
      ]),
    );
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("artists and tracks appear in their lists and the sitemap", async ({ page, request }) => {
    await page.goto("/artists");
    await expect(page.getByRole("link", { name: dj, exact: true })).toBeVisible();
    await page.goto("/tracks");
    await expect(page.getByRole("link", { name: trackTitle })).toBeVisible();
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain(`/artists/${artistSlug}`);
  });
});

test("an alias added in the editor shows on the artist page", async ({ page }) => {
  await page.goto(`/admin/artists?q=${encodeURIComponent(dj)}`);
  await page.getByRole("link", { name: dj, exact: true }).click();
  await page.getByLabel("Add an alias").fill(`Old Catalog Name ${run}`);
  await page.getByRole("button", { name: "Add alias" }).click();
  await expect(page.getByRole("list", { name: "Aliases" })).toContainText(
    `Old Catalog Name ${run}`,
  );

  await page.goto(`/artists/${artistSlug}`);
  await expect(page.getByText("Also known as")).toBeVisible();
  await expect(page.getByText(`Old Catalog Name ${run}`)).toBeVisible();
});

test("a similar name waits in review and merges only on request", async ({ page }) => {
  await createSet(page, djTypo, false);
  await page.goto(`/admin/artists?q=${encodeURIComponent(djTypo)}`);
  await page.getByRole("link", { name: djTypo, exact: true }).click();
  await expect(page.getByText(/possible duplicate/)).toBeVisible();
  await page.getByRole("link", { name: "Open the public page" }).click();
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/artists\/[a-z0-9-]+$/);
  typoSlug = new URL(page.url()).pathname.split("/").pop() ?? "";
  expect(typoSlug).not.toBe(artistSlug);

  await page.goto(`/admin/review?q=${encodeURIComponent(djTypo)}`);
  const item = page
    .getByRole("listitem")
    .filter({ hasText: `${djTypo} (new) may be the same as ${dj} (existing)` });
  await expect(item).toHaveCount(1);
  await item.getByRole("button", { name: /^Same: merge/ }).click();
  // Destructive: the merge asks for confirmation first.
  await item.getByRole("button", { name: "Merge", exact: true }).click();
  await expect(item).toHaveCount(0);

  const response = await page.goto(`/artists/${typoSlug}`);
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(new RegExp(`/artists/${artistSlug}$`));
  await expect(page.locator("article header")).toContainText(djTypo);
});

test("editor pages for screenshots", async ({ page }) => {
  for (const [path, name] of [
    [`/artists/${artistSlug}`, "artist"],
    ["/admin/review", "admin-review"],
  ] as const) {
    await page.goto(path);
    await page.screenshot({ path: `test-results/screens/stage06-${name}.png`, fullPage: true });
  }
});
