import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** Global search over published records. Disposable test database; synthetic names. */
const username = process.env.ADMIN_USERNAME ?? "";
const password = process.env.ADMIN_PASSWORD ?? "";
test.skip(!username || !password || !process.env.DATABASE_URL, "Needs ADMIN_* and DATABASE_URL");
test.describe.configure({ mode: "serial" });

const word = `qz${Date.now().toString(36)}`;
const performer = `Ámelié Search ${word}`;
const tracklist = Array.from(
  { length: 5 },
  (_, i) => `0${i + 1}. Search Artist ${i} - Search Tune ${i} | 0${i}:00`,
).join("\n");

test.describe("setup", () => {
  test.use({ httpCredentials: { username, password } });

  test("publish a set to search for", async ({ page }) => {
    await page.goto("/admin/sets/new");
    await page.getByLabel("Link to the set").fill(`https://www.mixcloud.com/search-dj/${word}/`);
    await page.getByRole("button", { name: "Load details" }).click();
    await page.getByLabel("Paste a tracklist").fill(tracklist);
    await page.getByRole("button", { name: "Add tracks", exact: true }).click();
    await page.getByLabel("Public name").fill(`${performer} – Warehouse Night`);
    await page.getByLabel("Performers").fill(performer);
    await page.getByLabel("Date (optional)").fill("2025-02-01");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page).toHaveURL(/\/admin\/sets\/[0-9a-f-]{36}$/);
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByRole("button", { name: "Move back to draft" })).toBeVisible();
  });
});

test("suggestions appear while typing, without accents, and open the canonical page", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByRole("combobox", { name: "Search or paste a link" });
  await input.fill(`amelie search ${word}`);
  const option = page.getByRole("option", { name: new RegExp(`Ámelié Search ${word}`) }).first();
  await expect(option).toBeVisible();
  await expect(input).toHaveAttribute("aria-expanded", "true");
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/(artists|sets)\/[a-z0-9-]+$/);
});

test("the results page groups results by type", async ({ page }) => {
  await page.goto(`/search?q=${encodeURIComponent(`amelie ${word}`)}`);
  await expect(page.getByRole("heading", { level: 2, name: "DJ sets" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Artists" })).toBeVisible();
  await expect(page.getByRole("link", { name: performer, exact: true })).toHaveAttribute(
    "href",
    /^\/artists\/[a-z0-9-]+$/,
  );
  // Proposed tracklists are labelled, not presented as fact.
  await expect(page.getByText("5 tracks, not verified yet")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("set results can be filtered and sorted without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`/search?q=${encodeURIComponent(`amelie ${word}`)}`);
  await page.getByRole("link", { name: /^DJ sets \(1\)$/ }).click();
  await expect(page).toHaveURL(/type=set/);
  await page.getByLabel("Sort by").selectOption("newest");
  await page.getByLabel("Year played").selectOption("2025");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/sort=newest/);
  await expect(page).toHaveURL(/year=2025/);
  await expect(page.getByText("1–1 of 1")).toBeVisible();
  await page.getByLabel("Played at").selectOption("festival");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText(/No dj sets match/)).toBeVisible();
  await context.close();
});

test("empty, too short and no-result searches explain what to do", async ({ page }) => {
  await page.goto("/search?q=a");
  await expect(page.getByText("Type at least 2 letters or numbers to search.")).toBeVisible();
  await page.goto(`/search?q=${encodeURIComponent(`nothing ${word} here`)}`);
  await expect(page.getByRole("heading", { name: /Nothing found/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add a DJ set" })).toBeVisible();
});

test("the suggestion API is limited and never indexed", async ({ request }) => {
  const short = await request.get("/api/search?q=a");
  expect(short.status()).toBe(200);
  expect(await short.json()).toEqual({ groups: [] });
  const response = await request.get(
    `/api/search?q=${encodeURIComponent(`amelie ${word}`)}&type=evil`,
  );
  expect(response.headers()["x-robots-tag"]).toContain("noindex");
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = (await response.json()) as { groups: { kind: string; hits: { href: string }[] }[] };
  expect(body.groups.length).toBeGreaterThan(0);
  for (const group of body.groups) expect(group.hits.length).toBeLessThanOrEqual(3);
});

test("screenshot", async ({ page }) => {
  await page.goto(`/search?q=${encodeURIComponent(`amelie ${word}`)}`);
  await page.screenshot({ path: "test-results/screens/stage08-results.png", fullPage: true });
  await page.goto("/");
  await page.getByRole("combobox", { name: "Search or paste a link" }).fill(`amelie ${word}`);
  await expect(page.getByRole("option").first()).toBeVisible();
  await page.screenshot({ path: "test-results/screens/stage08-suggestions.png" });
});
