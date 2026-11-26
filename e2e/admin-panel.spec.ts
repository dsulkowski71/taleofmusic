import { expect, test, type Browser, type Page } from "@playwright/test";

/** Editor panel: dashboard, catalogue editing with review step, audit, roles, removal. */
const username = process.env.ADMIN_USERNAME ?? "";
const password = process.env.ADMIN_PASSWORD ?? "";
test.skip(!username || !password || !process.env.DATABASE_URL, "Needs ADMIN_* and DATABASE_URL");
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
const venue = `Panel Hall ${run}`;
const setTitle = `Panel DJ ${run} – Panel Night`;
const member = {
  name: `Panel Member ${run}`,
  email: `panel-${run}@example.com`,
  password: "panel-long-password",
};
let memberState: Awaited<ReturnType<ReturnType<Page["context"]>["storageState"]>> | undefined;

async function editor(browser: Browser) {
  const context = await browser.newContext({ httpCredentials: { username, password } });
  return context.newPage();
}

test("setup: a set at a venue, and a member account", async ({ browser, page }) => {
  const admin = await editor(browser);
  await admin.goto("/admin/sets/new");
  await admin.getByLabel("Link to the set").fill(`https://www.mixcloud.com/panel-dj/${run}/`);
  await admin.getByRole("button", { name: "Load details" }).click();
  await admin.getByLabel("Public name").fill(setTitle);
  await admin.getByLabel("Performers").fill(`Panel DJ ${run}`);
  await admin.getByLabel("Venue (optional)").fill(venue);
  await admin.getByRole("button", { name: "Save draft" }).click();
  await expect(admin).toHaveURL(/\/admin\/sets\/[0-9a-f-]{36}$/);
  await admin.getByRole("button", { name: "Publish" }).click();
  await expect(admin.getByRole("button", { name: "Move back to draft" })).toBeVisible();
  await admin.context().close();

  await page.goto("/sign-up");
  await page.getByLabel("Name shown with your suggestions").fill(member.name);
  await page.getByLabel("Email").fill(member.email);
  await page.getByLabel("Password").fill(member.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/account$/);
  memberState = await page.context().storageState();
});

test("the dashboard shows the queues", async ({ browser }) => {
  const admin = await editor(browser);
  await admin.goto("/admin");
  await expect(admin.getByRole("heading", { level: 1, name: "Editor" })).toBeVisible();
  await expect(admin.getByRole("link", { name: /Suggestions to moderate/ })).toBeVisible();
  await expect(admin.getByRole("link", { name: /Published sets/ })).toBeVisible();
  await admin.screenshot({ path: "test-results/screens/stage11-dashboard.png", fullPage: true });
  await admin.context().close();
});

test("editing a venue shows the changes before saving, and is audited", async ({ browser }) => {
  const admin = await editor(browser);
  await admin.goto(`/admin/venues?q=${encodeURIComponent(venue)}`);
  await admin.getByRole("link", { name: venue, exact: true }).click();
  await admin.getByLabel("City (optional)").fill("Rotterdam");
  await admin.getByLabel("Country code (optional)").fill("NL");
  await admin.getByRole("button", { name: "Review changes" }).click();
  const review = admin.getByRole("region", { name: "Review changes" });
  await expect(review).toContainText("City");
  await expect(review).toContainText("Rotterdam");
  await admin.screenshot({
    path: "test-results/screens/stage11-review-changes.png",
    fullPage: true,
  });
  await review.getByRole("button", { name: "Save changes" }).click();
  await expect(admin.getByText("Changes saved.")).toBeVisible();
  await expect(admin.getByRole("list", { name: "Audit log" })).toContainText(
    "City “—” → “Rotterdam”",
  );

  await admin.goto(`/admin/audit?q=${encodeURIComponent(venue)}`);
  await expect(admin.getByRole("list", { name: "Audit log" })).toContainText(
    `Edited venue “${venue}”`,
  );
  await admin.context().close();
});

test("a member can't open the editor, even with a session", async ({ browser, page }) => {
  expect((await page.goto("/admin"))?.status()).toBe(401);
  const context = await browser.newContext({ storageState: memberState });
  const memberPage = await context.newPage();
  // Signed in as a member: the editor asks for its password instead of opening.
  expect((await memberPage.goto("/admin"))?.status()).toBe(401);
  await expect(memberPage).toHaveURL(/\/admin\?login=1$/);
  expect((await memberPage.goto("/admin/venues"))?.status()).toBe(401);
  await context.close();
});

test("an account with the admin role can use the editor", async ({ browser }) => {
  const admin = await editor(browser);
  await admin.goto("/admin/users");
  await admin.getByLabel(`Role of ${member.name}`).selectOption("admin");
  await expect(admin.getByLabel(`Role of ${member.name}`)).toHaveValue("admin");
  await admin.goto("/admin/audit");
  await expect(admin.getByRole("list", { name: "Audit log" })).toContainText(
    `Changed role of ${member.name}: user → admin`,
  );
  await admin.context().close();

  const context = await browser.newContext({ storageState: memberState });
  const page = await context.newPage();
  await page.goto("/admin");
  await expect(page.getByText(`Signed in as ${member.name}`)).toBeVisible();
  // An admin can't change their own role (no accidental lock-out).
  await page.goto("/admin/users");
  await page.getByLabel(`Role of ${member.name}`).selectOption("user");
  await expect(page.getByText("You can't change your own role")).toBeVisible();
  await context.close();
});

test("removing a set needs its exact name", async ({ browser }) => {
  const admin = await editor(browser);
  await admin.goto(`/admin/sets?q=${encodeURIComponent(`panel dj ${run}`)}`);
  await admin.getByRole("link", { name: setTitle }).click();
  const button = admin.getByRole("button", { name: "Remove from the site" });
  await expect(button).toBeDisabled();
  await admin.getByLabel(/Type the set's public name to confirm/).fill(setTitle);
  await button.click();
  await expect(admin).toHaveURL(/\/admin\/sets$/);
  await admin.goto(`/admin/audit?q=${encodeURIComponent(setTitle)}`);
  await expect(admin.getByRole("list", { name: "Audit log" })).toContainText(
    `Removed set “${setTitle}”`,
  );
  await admin.context().close();
});
