import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Festivals, editions and events created from the set editor. Disposable test database only;
 * every name is synthetic and unique per run.
 */
const username = process.env.ADMIN_USERNAME ?? "";
const password = process.env.ADMIN_PASSWORD ?? "";
test.skip(!username || !password || !process.env.DATABASE_URL, "Needs ADMIN_* and DATABASE_URL");
test.describe.configure({ mode: "serial" });
test.use({ httpCredentials: { username, password } });

const run = Date.now();
const festival = `Test Harbour Fest ${run}`;
const eventName = `Test Night Shift ${run}`;

const tracklist = Array.from(
  { length: 5 },
  (_, i) => `0${i + 1}. Occasion Artist ${i} - Occasion Tune ${i} | 0${i}:00`,
).join("\n");

let firstSetSlug = "";
let editionPath = "";

async function createSet(
  page: Page,
  performer: string,
  fill: (page: Page) => Promise<void>,
): Promise<string> {
  await page.goto("/admin/sets/new");
  await page
    .getByLabel("Link to the set")
    .fill(
      `https://www.mixcloud.com/occasion-dj/${run}-${performer.toLowerCase().replace(/\W+/g, "-")}/`,
    );
  await page.getByRole("button", { name: "Load details" }).click();
  await page.getByLabel("Paste a tracklist").fill(tracklist);
  await page.getByRole("button", { name: "Add tracks", exact: true }).click();
  await page.getByLabel("Public name").fill(`${performer} – Occasion`);
  await page.getByLabel("Performers").fill(performer);
  await fill(page);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/admin\/sets\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("button", { name: "Move back to draft" })).toBeVisible();
  return page.getByLabel("Page address").inputValue();
}

const atFestival = (stage: string) => async (page: Page) => {
  await page.getByRole("radio", { name: /^Festival/ }).check();
  await page.getByLabel("Festival", { exact: true }).fill(festival);
  await page.getByLabel("Year", { exact: true }).fill("2025");
  await page.getByLabel("Stage (optional)").fill(stage);
  await page.getByLabel("Venue (optional)").fill(`Test Harbour Park ${run}`);
  await page.getByLabel("City (optional)").fill("Rotterdam");
  await page.getByLabel("Country code").fill("NL");
};

test("the editor validates the festival fields", async ({ page }) => {
  await page.goto("/admin/sets/new");
  await page
    .getByLabel("Link to the set")
    .fill(`https://www.mixcloud.com/occasion-dj/${run}-validation/`);
  await page.getByRole("button", { name: "Load details" }).click();
  await page.getByLabel("Public name").fill("Validation – Occasion");
  await page.getByLabel("Performers").fill("Validation DJ");
  await page.getByRole("radio", { name: /^Festival/ }).check();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Fill in the festival name.")).toBeVisible();
  await expect(page.getByText("Fill in the year of the edition, e.g. 2025.")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/sets\/new/);
});

test("two sets at one festival edition", async ({ page }) => {
  firstSetSlug = await createSet(page, `Occasion DJ A ${run}`, atFestival("Main Stage"));
  await createSet(page, `Occasion DJ B ${run}`, atFestival("Main Stage"));
  // Reloading the editor shows what was saved.
  await page.reload();
  await expect(page.getByLabel("Festival", { exact: true })).toHaveValue(festival);
  await expect(page.getByLabel("Stage (optional)")).toHaveValue("Main Stage");
});

test("one set at an event", async ({ page }) => {
  await createSet(page, `Occasion DJ C ${run}`, async (p) => {
    await p.getByLabel("Date (optional)").fill("2025-03-08");
    await p.getByRole("radio", { name: /^Event/ }).check();
    await p.getByLabel("Event", { exact: true }).fill(eventName);
  });
});

test.describe("public pages", () => {
  test.use({ httpCredentials: undefined });

  test("the set links to its festival edition", async ({ page }) => {
    await page.goto(`/sets/${firstSetSlug}`);
    await expect(page.getByText("Main Stage")).toBeVisible();
    await expect(page.getByText(`Test Harbour Park ${run}, Rotterdam`)).toBeVisible();
    await page.getByRole("link", { name: `${festival} 2025` }).click();
    await expect(page).toHaveURL(/\/festivals\/[a-z0-9-]+\/2025$/);
    editionPath = new URL(page.url()).pathname;
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${festival} 2025`);
    await expect(page).toHaveTitle(`${festival} 2025 DJ Sets & Tracklists`);
    // Two published, indexed sets: the edition is indexed.
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /^index/);
    await expect(
      page.getByRole("region", { name: "Main Stage" }).getByRole("listitem"),
    ).toHaveCount(2);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test("the festival page lists its editions and the list page links to it", async ({ page }) => {
    await page.goto("/festivals");
    await page.getByRole("link", { name: festival }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(festival);
    await expect(page.getByRole("link", { name: `${festival} 2025` })).toHaveAttribute(
      "href",
      editionPath,
    );
  });

  test("a one-set event is public but not indexed", async ({ page }) => {
    await page.goto(`/events`);
    await page.getByRole("link", { name: eventName }).click();
    await expect(page).toHaveURL(/\/events\/[a-z0-9-]+-2025-03-08$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(eventName);
    await expect(page.getByText("8 Mar 2025").first()).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  });

  test("only indexed occasion pages are in the sitemap", async ({ request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain(editionPath);
    expect(sitemap).not.toContain("/events/test-night-shift");
  });
});

test("editor screenshot", async ({ page }) => {
  await page.goto("/admin/sets/new");
  await page
    .getByLabel("Link to the set")
    .fill(`https://www.mixcloud.com/occasion-dj/${run}-shot/`);
  await page.getByRole("button", { name: "Load details" }).click();
  await page.getByRole("radio", { name: /^Festival/ }).check();
  await page.getByRole("heading", { name: "Where it was played" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/screens/stage07-editor.png", fullPage: true });
  await page.goto(editionPath);
  await page.screenshot({ path: "test-results/screens/stage07-edition.png", fullPage: true });
});
