import { expect, test } from "@playwright/test";

/** Pasting text with a link pre-fills the whole form. Disposable test database. */
const username = process.env.ADMIN_USERNAME ?? "";
const password = process.env.ADMIN_PASSWORD ?? "";
test.skip(!username || !password || !process.env.DATABASE_URL, "Needs ADMIN_* and DATABASE_URL");
test.use({ httpCredentials: { username, password } });

test("pasting the description with the link fills in the set", async ({ page }) => {
  const run = Date.now();
  await page.goto("/admin/sets/new");
  await page
    .getByLabel("Link to the set")
    .fill(
      [
        `Autofill DJ ${run} @ Qlimax 2023 | Mainstage`,
        `https://www.mixcloud.com/autofill-dj/qlimax-${run}/`,
        "Recorded live on 25 November 2023",
        "Venue: GelreDome, Arnhem",
        "Tracklist:",
        "01. Intro | 00:00",
        "02. DJ Isaac - I Want You | 00:20",
        "03. Headhunterz - Dragonborn | 03:10",
      ].join("\n"),
    );
  await page.getByRole("button", { name: "Load details" }).click();

  await expect(page.getByText("Filled in automatically — check before saving:")).toBeVisible();
  await expect(page.getByLabel("Performers")).toHaveValue(`Autofill DJ ${run}`);
  await expect(page.getByLabel("Public name")).toHaveValue(`Autofill DJ ${run} – Qlimax 2023`);
  await expect(page.getByLabel("Date (optional)")).toHaveValue("2023-11-25");
  await expect(page.getByRole("radio", { name: /^Festival/ })).toBeChecked();
  await expect(page.getByLabel("Festival", { exact: true })).toHaveValue("Qlimax");
  await expect(page.getByLabel("Year", { exact: true })).toHaveValue("2023");
  await expect(page.getByLabel("Stage (optional)")).toHaveValue("Mainstage");
  await expect(page.getByLabel("Venue (optional)")).toHaveValue("GelreDome");
  await expect(page.getByLabel("City (optional)")).toHaveValue("Arnhem");
  await expect(page.getByRole("heading", { name: /Tracklist/ })).toContainText("(3)");

  // One click saves everything that was filled in.
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/admin\/sets\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel("Festival", { exact: true })).toHaveValue("Qlimax");
  await page.screenshot({ path: "test-results/screens/stage08-autofill.png", fullPage: true });
});

test("text without a link asks for the link", async ({ page }) => {
  await page.goto("/admin/sets/new");
  await page.getByLabel("Link to the set").fill("Some DJ @ Some Club 2025");
  await page.getByRole("button", { name: "Load details" }).click();
  await expect(page.getByText(/Add the link to the set/)).toBeVisible();
});
