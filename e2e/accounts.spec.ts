import { expect, test, type Page } from "@playwright/test";
import { latestLink } from "./mail";

/** Accounts: email links, password reset, settings, public profile, privacy between members. */
test.skip(!process.env.DATABASE_URL, "Needs DATABASE_URL");
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
const person = {
  name: `Profile ${run}`,
  email: `profile-${run}@example.com`,
  password: "first-long-password",
};

async function signUp(page: Page, who: { name: string; email: string; password: string }) {
  await page.goto("/sign-up");
  await page.getByLabel("Name shown with your suggestions").fill(who.name);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/account$/);
}

test("signing up asks to confirm the email address", async ({ page }) => {
  await signUp(page, person);
  await expect(page.getByRole("heading", { name: "Confirm your email address" })).toBeVisible();
  await page.goto(await latestLink(person.email, /Confirm your email/));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByText("Your email address is confirmed.")).toBeVisible();
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Confirm your email address" })).toHaveCount(0);
});

test("a confirmation link works only once", async ({ page }) => {
  const link = await latestLink(person.email, /Confirm your email/);
  await page.goto(link);
  await expect(
    page.getByRole("heading", { name: "This link doesn't work any more" }),
  ).toBeVisible();
});

test("signing in with an email link, without a password", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email for the link").fill(person.email);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByText(/If an account uses this address/)).toBeVisible();
  await page.goto(await latestLink(person.email, /sign-in link/));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(person.name);
});

test("an unknown address gets the same answer (no account probing)", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email for the link").fill(`nobody-${run}@example.com`);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByText(/If an account uses this address/)).toBeVisible();
});

test("resetting a forgotten password", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await page.getByLabel("Email", { exact: true }).fill(person.email);
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByText(/If an account uses this address/)).toBeVisible();
  await page.goto(await latestLink(person.email, /Reset your password/));
  await page.getByLabel("New password").fill("second-long-password");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/\/account$/);
  person.password = "second-long-password";
});

test("settings: public profile and password change", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(person.email);
  await page.getByLabel("Password").fill(person.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);

  await page.screenshot({ path: "test-results/screens/stage10-account.png", fullPage: true });
  await page.getByRole("link", { name: "Settings" }).click();
  await page.screenshot({ path: "test-results/screens/stage10-settings.png", fullPage: true });
  await page.getByLabel("Show my public profile").check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  await page.reload();
  await page.getByRole("link", { name: /\/members\// }).click();
  await expect(page.getByRole("heading", { level: 1, name: person.name })).toBeVisible();
  await expect(page.getByText(person.email)).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const profileUrl = page.url();

  await page.goto("/account/settings");
  await page.getByLabel("Current password").fill("wrong-password-here");
  await page.getByLabel("New password").fill("third-long-password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("The current password is incorrect.")).toBeVisible();
  await page.getByLabel("Current password").fill(person.password);
  await page.getByLabel("New password").fill("third-long-password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText(/Password changed/)).toBeVisible();

  // Turning the profile off hides the page.
  await page.getByLabel("Show my public profile").uncheck();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  expect((await page.goto(profileUrl))?.status()).toBe(404);
});

test("one member can't open another member's submission", async ({ browser }) => {
  const other = await browser.newContext();
  const page = await other.newPage();
  await signUp(page, {
    name: `Other ${run}`,
    email: `other-${run}@example.com`,
    password: "other-long-password",
  });
  const response = await page.goto("/account/submissions/00000000-0000-4000-8000-000000000000");
  expect(response?.status()).toBe(404);
  await other.close();
});
