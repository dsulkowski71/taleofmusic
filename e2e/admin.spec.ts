import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Editor flow against the real server and a disposable test database.
 * In CI, fetching from platforms is switched off (SET_IMPORT_FETCH_ENABLED=false),
 * so these tests never depend on YouTube, SoundCloud or Mixcloud being reachable.
 */
const username = process.env.ADMIN_USERNAME ?? "";
const password = process.env.ADMIN_PASSWORD ?? "";

test.skip(!username || !password || !process.env.DATABASE_URL, "Needs ADMIN_* and DATABASE_URL");

test("the editor asks for credentials and is not indexed", async ({ request }) => {
  const response = await request.get("/admin/sets");
  expect(response.status()).toBe(401);
  expect(response.headers()["www-authenticate"]).toContain("Basic");
  expect(response.headers()["x-robots-tag"]).toContain("noindex");
});

test("wrong credentials are refused", async ({ browser }) => {
  const context = await browser.newContext({
    httpCredentials: { username, password: "wrong-password-123456" },
  });
  const response = await (await context.newPage()).goto("/admin/sets");
  expect(response?.status()).toBe(401);
  await context.close();
});

test.describe("signed in", () => {
  // One worker, in order: the duplicate test reuses the link saved by the first test.
  test.describe.configure({ mode: "serial" });
  test.use({ httpCredentials: { username, password } });

  const link = `https://www.mixcloud.com/e2e-dj/e2e-show-${Date.now()}/`;

  test("add a set from a link, edit the tracklist, save and publish", async ({ page }) => {
    await page.goto("/admin/sets/new");
    await page.getByLabel("Link to the set").fill(link);
    await page.getByRole("button", { name: "Load details" }).click();

    await expect(page.getByRole("heading", { name: "Mixcloud link" })).toBeVisible();
    await expect(page.getByText("Loading details from platforms is switched off")).toBeVisible();

    // Validation: nothing is saved without a public name and a performer.
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Give the set a public name")).toBeVisible();

    await page.getByLabel("Public name").fill("E2E Performer – E2E Club");
    await page.getByLabel("Performers").fill("E2E Performer");

    const addTrack = page.getByRole("button", { name: "Add track", exact: true });
    await addTrack.click();
    await addTrack.click();
    await addTrack.click();

    const track = (n: number) => page.getByRole("listitem", { name: `Track ${n}` });
    await track(1).getByLabel("Time").fill("10:00");
    await track(1).getByLabel("Artist").fill("Later Artist");
    await track(1).getByLabel("Title").fill("Later Title");
    await track(2).getByLabel("Time").fill("0:00");
    await track(2).getByLabel("Artist").fill("Opening Artist");
    await track(2).getByLabel("Title").fill("Opening Title");
    await track(3).getByLabel("Time").fill("5:00");
    await track(3).getByLabel("Unidentified (ID)").check();

    await page.getByRole("button", { name: "Sort by time" }).click();
    await expect(track(1).getByLabel("Artist")).toHaveValue("Opening Artist");
    await expect(track(3).getByLabel("Artist")).toHaveValue("Later Artist");

    await page.getByRole("button", { name: "Move track 3 up" }).click();
    await expect(track(2).getByLabel("Artist")).toHaveValue("Later Artist");

    // Invalid timestamp is caught before saving.
    await track(1).getByLabel("Time").fill("0:75");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Use m:ss or h:mm:ss")).toBeVisible();
    await track(1).getByLabel("Time").fill("0:00");

    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page).toHaveURL(/\/admin\/sets\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("E2E Performer – E2E Club");
    await expect(page.getByText("Draft", { exact: true })).toBeVisible();

    // Saved rows come back in the edited order.
    await expect(track(1).getByLabel("Artist")).toHaveValue("Opening Artist");
    await expect(track(2).getByLabel("Artist")).toHaveValue("Later Artist");
    await expect(track(3).getByLabel("Unidentified (ID)")).toBeChecked();

    await page.getByRole("button", { name: "Remove track 2" }).click();
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByRole("status")).toContainText("Saved.");
    await page.reload();
    await expect(page.getByRole("heading", { name: /Tracklist/ })).toContainText("(2)");

    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByText("Published", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Move back to draft" })).toBeVisible();

    await page.goto("/admin/sets?q=E2E%20Performer");
    await expect(page.getByRole("link", { name: "E2E Performer – E2E Club" })).toBeVisible();
  });

  test("the same upload can't be added twice", async ({ page }) => {
    await page.goto("/admin/sets/new");
    await page.getByLabel("Link to the set").fill(link);
    await page.getByRole("button", { name: "Load details" }).click();
    await page.getByLabel("Public name").fill("Duplicate Attempt");
    await page.getByLabel("Performers").fill("E2E Performer");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page).toHaveURL(/\/admin\/sets\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("E2E Performer – E2E Club");
  });

  test("a whole tracklist can be pasted at once", async ({ page }) => {
    await page.goto("/admin/sets/new");
    await page
      .getByLabel("Link to the set")
      .fill(`https://www.mixcloud.com/e2e-dj/paste-${Date.now()}/`);
    await page.getByRole("button", { name: "Load details" }).click();

    await page
      .getByLabel("Paste a tracklist")
      .fill(
        [
          "01. Intro | [00:00](https://www.youtube.com/watch?v=abcDEF12345)",
          "02. Paste Artist - Paste Track | [00:20](https://www.youtube.com/watch?v=abcDEF12345&t=20s)",
          "03. Duo A x Duo B - Second Paste (Someone Remix) | [01:28](https://www.youtube.com/watch?v=abcDEF12345&t=88s)",
          "04. ID - ID | [02:20](https://www.youtube.com/watch?v=abcDEF12345&t=140s)",
          "Thanks for listening!",
        ].join("\n"),
      );
    await page.getByRole("button", { name: "Add tracks", exact: true }).click();
    await expect(page.getByText("4 tracks added, 1 line skipped")).toBeVisible();

    const track = (n: number) => page.getByRole("listitem", { name: `Track ${n}` });
    await expect(track(1).getByLabel("Title")).toHaveValue("Intro");
    await expect(track(1).getByLabel("Artist")).toHaveValue("");
    await expect(track(2).getByLabel("Time")).toHaveValue("0:20");
    await expect(track(3).getByLabel("Artist")).toHaveValue("Duo A x Duo B");
    await expect(track(3).getByLabel("Version")).toHaveValue("Someone Remix");
    await expect(track(3).getByLabel("Time")).toHaveValue("1:28");
    await expect(track(4).getByLabel("Unidentified (ID)")).toBeChecked();

    await page.getByLabel("Public name").fill("Paste Test Performer – Paste Test Club");
    await page.getByLabel("Performers").fill("Paste Test Performer");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page).toHaveURL(/\/admin\/sets\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: /Tracklist/ })).toContainText("(4)");
  });

  test("unsupported links are rejected on the server", async ({ page }) => {
    await page.goto("/admin/sets/new");
    await page.getByLabel("Link to the set").fill("https://example.com/some/set");
    await page.getByRole("button", { name: "Load details" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Only YouTube, SoundCloud and Mixcloud" }),
    ).toBeVisible();
  });

  test("the editor has no serious accessibility issues", async ({ page }) => {
    await page.goto("/admin/sets/new");
    await page
      .getByLabel("Link to the set")
      .fill(`https://www.mixcloud.com/e2e-dj/a11y-${Date.now()}/`);
    await page.getByRole("button", { name: "Load details" }).click();
    await page.getByRole("button", { name: "Add track", exact: true }).click();
    await page.getByLabel("Public name").fill("Screenshot Performer – Screenshot Club");
    await page.getByRole("listitem", { name: "Track 1" }).getByLabel("Time").fill("0:00");
    await page.screenshot({ path: "test-results/screens/desktop-editor.png", fullPage: true });
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    const serious = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
