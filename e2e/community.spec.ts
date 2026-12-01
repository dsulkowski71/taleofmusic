import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { latestLink } from "./mail";

/** Accounts, ID Hunter, suggestions and moderation. Disposable test database; synthetic data. */
const username = process.env.ADMIN_USERNAME ?? "";
const password = process.env.ADMIN_PASSWORD ?? "";
test.skip(!username || !password || !process.env.DATABASE_URL, "Needs ADMIN_* and DATABASE_URL");
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
const member = {
  name: `Hunter ${run}`,
  email: `hunter-${run}@example.com`,
  password: "a-long-member-password",
};
const setTitle = `Community Night ${run} – Warehouse`;
const idTitle = `Found It ${run}`;

async function editorPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ httpCredentials: { username, password } });
  return context.newPage();
}

let memberState: Awaited<ReturnType<ReturnType<Page["context"]>["storageState"]>> | undefined;

async function memberPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ storageState: memberState });
  return context.newPage();
}

test("the editor publishes a set with an unidentified track", async ({ browser }) => {
  const page = await editorPage(browser);
  await page.goto("/admin/sets/new");
  await page.getByLabel("Link to the set").fill(`https://www.mixcloud.com/community-dj/${run}/`);
  await page.getByRole("button", { name: "Load details" }).click();
  await page
    .getByLabel("Paste a tracklist")
    .fill(
      [
        "01. Opener - First Tune | 00:00",
        "02. ID - ID | 04:30",
        "03. Closer - Last Tune | 09:00",
      ].join("\n"),
    );
  await page.getByRole("button", { name: "Add tracks", exact: true }).click();
  // Make sure row 2 is an ID.
  const idBoxes = page.getByLabel("Unidentified (ID)");
  if (!(await idBoxes.nth(1).isChecked())) await idBoxes.nth(1).check();
  await page.getByLabel("Public name").fill(setTitle);
  await page.getByLabel("Performers").fill(`Community DJ ${run}`);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/admin\/sets\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("button", { name: "Move back to draft" })).toBeVisible();
  await page.context().close();
});

test("add tracks to my playlist and keep listening on other pages", async ({ page }) => {
  await page.goto("/id-hunter");
  await page
    .getByRole("listitem")
    .filter({ hasText: setTitle })
    .getByRole("link", { name: "I know this track" })
    .first()
    .click();
  await page.getByRole("button", { name: "Add to playlist: Closer – Last Tune" }).click();
  await page.getByRole("button", { name: "Add to playlist: Opener – First Tune" }).click();
  await page.getByRole("button", { name: "Play the playlist" }).click();
  const panel = page.getByRole("region", { name: "Playlists" });
  await page.getByRole("button", { name: /My playlist/ }).click();
  // The player sits just above the list (in the corner when the list is closed).
  await expect(page.locator('iframe[title*="on Mixcloud"]')).toHaveAttribute(
    "src",
    /mixcloud\.com\/widget/,
  );
  await panel.getByRole("button", { name: "Move Opener – First Tune up" }).click();
  await expect(panel.getByRole("listitem").first()).toContainText("Opener – First Tune");
  // The playlist is kept in this browser.
  await page.goto("/sets");
  await expect(page.getByRole("button", { name: "Play the playlist" })).toBeVisible();
});

test("beside the tracklist: listen to an ID from its moment, then name it", async ({ page }) => {
  await page.goto("/id-hunter");
  await page
    .getByRole("listitem")
    .filter({ hasText: setTitle })
    .getByRole("link", { name: "I know this track" })
    .first()
    .click();
  await expect(page).toHaveURL(/suggest=2/);
  // A time in the tracklist plays the set here, from that moment.
  await page.getByRole("button", { name: "Play track 3 from 9:00" }).click();
  await expect(page.getByRole("region", { name: "Player" }).locator("iframe")).toHaveCount(1);
  const panel = page.getByRole("complementary", { name: "Know this ID?" });
  await expect(panel).toContainText("Track 2");
  await panel.getByRole("button", { name: "Listen to track 2 at 4:30" }).click();
  const bar = page.getByRole("region", { name: "Player" });
  await expect(bar.locator("iframe")).toHaveAttribute(
    "src",
    /^https:\/\/www\.mixcloud\.com\/widget\/iframe\/.*autoplay=1/,
  );
  await page.goto("/");
  await page.goBack();
  await page
    .getByRole("complementary", { name: "Know this ID?" })
    .getByRole("link", { name: "Name track 2" })
    .click();
  await expect(page).toHaveURL(/suggest=2#suggest/);
});

test("Know this ID? on the home page plays an ID from its moment and links to its set", async ({
  page,
}) => {
  await page.goto("/");
  const ids = page.getByRole("region", { name: "Know this ID?" });
  // Plays right here, saying which set it comes from, with a way to open it.
  await ids.getByRole("button", { name: `Play ${setTitle} from 4:30` }).click();
  await expect(ids.locator("iframe")).toHaveAttribute("src", /autoplay=1/);
  await expect(ids).toContainText(`Playing from 4:30 in ${setTitle}`);
  // Naming it right here opens a small form (it isn't sent in this test).
  await ids.getByRole("button", { name: `Name it: track 2 of ${setTitle}` }).click();
  await expect(ids.getByRole("form", { name: "Name track 2" })).toBeVisible();
  await ids.getByRole("link", { name: "Open the set and its tracklist" }).click();
  await expect(page).toHaveURL(/\?play=1&t=270$/);
  await expect(page.getByRole("region", { name: "Player" }).locator("iframe")).toHaveCount(1);
});

test("a visitor signs up from ID Hunter and suggests the ID", async ({ page }) => {
  await page.goto("/id-hunter");
  const item = page.getByRole("listitem").filter({ hasText: setTitle });
  await item.getByRole("link", { name: "I know this track" }).first().click();
  await expect(page).toHaveURL(/suggest=2/);
  await page.locator("#suggest").getByRole("link", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByLabel("Name shown with your suggestions").fill(member.name);
  await page.getByLabel("Email").fill(member.email);
  await page.getByLabel("Password").fill(member.password);
  await page.getByRole("button", { name: "Create account" }).click();
  // Back on the set, at the form, with the ID row chosen.
  await expect(page).toHaveURL(/\/sets\/.+suggest=2/);
  const setUrl = page.url();
  // Suggestions need a confirmed email: open the link from the welcome email.
  await page.goto(await latestLink(member.email, /Confirm your email/));
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await expect(page.getByText("Your email address is confirmed.")).toBeVisible();
  await page.goto(setUrl);
  await expect(page.getByRole("radio", { name: /Submit an ID/ })).toBeChecked();
  await expect(page.getByLabel("Track in the tracklist")).toHaveValue("2");
  await page.getByLabel("Artist", { exact: true }).fill("Secret Artist");
  await page.getByLabel("Title", { exact: true }).fill(idTitle);
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(page.getByText(/Your suggestion is waiting for a moderator/)).toBeVisible();
  memberState = await page.context().storageState();

  // Shown on the set as an unconfirmed community suggestion.
  await page.reload();
  await expect(page.getByText("Community suggestions — not confirmed")).toBeVisible();
  const results = await new AxeBuilder({ page }).include("#suggest").analyze();
  expect(results.violations).toEqual([]);
});

test("moderation is closed to members and visitors", async ({ browser, page }) => {
  expect((await page.goto("/moderation"))?.status()).toBe(404);
  const memberView = await memberPage(browser);
  expect((await memberView.goto("/moderation"))?.status()).toBe(404);
  await memberView.context().close();
});

test("the editor asks for evidence; the member sees the note and adds it", async ({ browser }) => {
  const editor = await editorPage(browser);
  await editor.goto(`/admin/moderation?q=${run}`);
  await editor.getByRole("link", { name: `Secret Artist – ${idTitle}` }).click();
  await editor.getByRole("radio", { name: "Ask for evidence" }).check();
  await editor.getByLabel(/Note to the submitter/).fill("Where did you hear it?");
  await editor.getByRole("button", { name: "Save decision" }).click();
  await expect(editor.getByText(/Saved\. The submitter can see/)).toBeVisible();

  const page = await memberPage(browser);
  await page.goto("/account");
  await expect(page.getByText("Evidence requested")).toBeVisible();
  await page.getByRole("link", { name: `Secret Artist – ${idTitle}` }).click();
  await expect(page.getByText("Where did you hear it?")).toBeVisible();
  await page.getByLabel("Note (optional)").fill("Played on the label's radio show.");
  await page.getByRole("button", { name: "Add evidence" }).click();
  await expect(page.getByText("Evidence added.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Under review").first()).toBeVisible();
  await page.context().close();

  // Accept: the row becomes a verified track (never "officially confirmed").
  await editor.reload();
  await editor.getByRole("radio", { name: "Accept" }).check();
  await editor.getByRole("button", { name: "Save decision" }).click();
  // The decision closes the submission: the form is replaced by the final status.
  await expect(editor.getByText("Closed — the decision is in the history above.")).toBeVisible();
  await expect(editor.getByText("Accepted").first()).toBeVisible();
  await editor.screenshot({ path: "test-results/screens/stage09-moderation.png", fullPage: true });
  await editor.context().close();
});

test("the accepted ID shows in the tracklist as verified", async ({ page }) => {
  await page.goto("/id-hunter");
  await page.goto(`/search?q=${encodeURIComponent(`community night ${run}`)}`);
  await page.getByRole("link", { name: setTitle }).first().click();
  const row = page.getByRole("listitem").filter({ hasText: idTitle });
  await expect(row.getByText("Verified")).toBeVisible();
  await expect(row.getByText("Confirmed")).toHaveCount(0);
});

test("a member suggests an edit from a row, adds a missing track and withdraws it", async ({
  browser,
}) => {
  const page = await memberPage(browser);
  await page.goto(`/search?q=${encodeURIComponent(`community night ${run}`)}`);
  await page.getByRole("link", { name: setTitle }).first().click();
  // Each open row links to the form with that row picked.
  await page.getByRole("link", { name: "Suggest an edit for track 3" }).click();
  await expect(page).toHaveURL(/suggest=3#suggest/);
  await expect(page.getByRole("radio", { name: /Suggest an edit/ })).toBeChecked();
  await expect(page.getByLabel("Track in the tracklist")).toHaveValue("3");
  await page.getByLabel("Artist", { exact: true }).fill(`Real Closer ${run}`);
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(page.getByText(/Your suggestion is waiting for a moderator/)).toBeVisible();

  await page.goto(page.url().replace(/\?.*$/, ""));
  await page.getByRole("link", { name: "Missing a track", exact: true }).click();
  // Wait for the navigation: the form opens fresh for the new choice.
  await expect(page).toHaveURL(/suggest=missing/);
  await expect(page.getByRole("radio", { name: /Missing a track/ })).toBeChecked();
  await page.getByLabel("Time", { exact: true }).fill("6:00");
  await page.getByLabel("Artist", { exact: true }).fill("Gap Artist");
  await page.getByLabel("Title", { exact: true }).fill(`Gap Tune ${run}`);
  await page.getByRole("button", { name: "Send suggestion" }).click();
  // On failure, the whole section text shows which message the form gave.
  await expect(page.locator("#suggest")).toContainText(
    "Your suggestion is waiting for a moderator",
  );

  // A second missing track 10 seconds away is the same suggestion.
  await page.goto(`${page.url().replace(/\?.*$/, "")}?suggest=missing&again=1`);
  await page.getByLabel("Time", { exact: true }).fill("6:10");
  await page.getByLabel("Artist", { exact: true }).fill("Someone");
  await page.getByLabel("Title", { exact: true }).fill(`Near Tune ${run}`);
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(page.getByText(/within 15 seconds/)).toBeVisible();
  // What was typed stays in the form after the message.
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(`Near Tune ${run}`);

  // Withdraw the missing track from the account.
  await page.goto("/account");
  await page.getByRole("link", { name: `Gap Artist – Gap Tune ${run}` }).click();
  await page.getByRole("button", { name: "Withdraw this suggestion" }).click();
  await page.getByRole("button", { name: "Withdraw", exact: true }).click();
  await expect(page.getByText("Withdrawn").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Withdraw this suggestion" })).toHaveCount(0);
  await page.screenshot({ path: "test-results/screens/stage12b-withdrawn.png", fullPage: true });
  await page.context().close();

  // Moderators see the edit in its own queue, with the current and proposed values.
  const editor = await editorPage(browser);
  await editor.goto(`/admin/moderation?queue=edits&q=${run}`);
  const item = editor.getByRole("listitem").filter({ hasText: `Real Closer ${run}` });
  await expect(item).toContainText("Now: Closer – Last Tune");
  await expect(editor.getByRole("listitem").filter({ hasText: `Gap Tune ${run}` })).toHaveCount(0);
  await editor.screenshot({
    path: "test-results/screens/stage12b-edits-queue.png",
    fullPage: true,
  });
  await editor.goto(`/admin/moderation?queue=ids&q=${run}&status=accepted`);
  await expect(editor.getByRole("link", { name: `Secret Artist – ${idTitle}` })).toBeVisible();
  await editor.context().close();
});

test("row menu: copy a link, find the track, add a media link that shows after a check", async ({
  browser,
}) => {
  const page = await memberPage(browser);
  await page.goto(`/search?q=${encodeURIComponent(`community night ${run}`)}`);
  await page.getByRole("link", { name: setTitle }).first().click();
  await page.getByRole("button", { name: "More for track 2" }).click();
  await page.getByRole("button", { name: "Copy link to this position" }).click();
  await expect(page.getByRole("status").filter({ hasText: /copied|#t2/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Beatport" })).toHaveAttribute(
    "href",
    /beatport\.com\/search\?q=Secret%20Artist/,
  );
  await page.getByRole("button", { name: "Add a media link" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a media link" });
  await dialog.getByLabel("Link to the track").fill("https://evil.example/track");
  await dialog.getByRole("button", { name: "Add link" }).click();
  await expect(dialog.getByText(/Use a link from/)).toBeVisible();
  await dialog.getByLabel("Link to the track").fill(`https://open.spotify.com/track/${run}?si=x`);
  await dialog.getByRole("button", { name: "Add link" }).click();
  await expect(dialog.getByText(/shows after a moderator checks it/)).toBeVisible();
  await page.screenshot({ path: "test-results/screens/tracklist-media-link.png" });
  await page.context().close();

  const editor = await editorPage(browser);
  await editor.goto("/admin/media-links");
  await editor.getByRole("button", { name: `Accept Spotify link for ${idTitle}` }).click();
  await expect(
    editor.getByRole("button", { name: `Accept Spotify link for ${idTitle}` }),
  ).toHaveCount(0);
  await editor.context().close();

  const visitor = await browser.newPage();
  await visitor.goto(`/search?q=${encodeURIComponent(`community night ${run}`)}`);
  await visitor.getByRole("link", { name: setTitle }).first().click();
  const row = visitor.locator("#t2");
  await expect(row.getByRole("link", { name: "Spotify", exact: true })).toHaveAttribute(
    "href",
    `https://open.spotify.com/track/${run}`,
  );
  await visitor.close();
});

test("plays are counted once per visitor and members can save a set", async ({ browser }) => {
  test.setTimeout(60_000);
  const realBrowser =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
  const visitorContext = await browser.newContext({ userAgent: realBrowser });
  const visitor = await visitorContext.newPage();
  await visitor.goto(`/search?q=${encodeURIComponent(`community night ${run}`)}`);
  await visitor.getByRole("link", { name: setTitle }).first().click();
  await expect(visitor).toHaveURL(/\/sets\/[a-z0-9-]+$/);
  const setUrl = visitor.url();
  // Signed out: the heart leads to sign-in.
  await expect(visitor.getByRole("link", { name: /Save/ })).toHaveAttribute(
    "href",
    /\/sign-in\?next=/,
  );
  const counted = visitor.waitForRequest((r) => r.url().endsWith("/api/views"), {
    timeout: 15_000,
  });
  await counted;
  await visitor.waitForTimeout(500);
  await visitor.reload();
  const plays = visitor
    .locator("dt", { hasText: "Plays, last 30 days" })
    .locator("xpath=following-sibling::dd");
  await expect(plays).toHaveText("1");
  await visitorContext.close();

  const page = await memberPage(browser);
  await page.goto(setUrl);
  // On failure this shows what the header offers instead.
  await expect(page.locator("article header")).toContainText("Save");
  await page.locator("article header").getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByRole("button", { name: /Saved/ })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/account/saved");
  await expect(page.getByRole("link", { name: setTitle, exact: true })).toBeVisible();
  await page.context().close();
});

test("a visitor adds a set from the home page without an account", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("region", { name: "Add a set or a tracklist" });
  await box
    .getByLabel("Link to the set")
    .fill(`https://www.mixcloud.com/guest-dj/guest-night-${run}/`);
  await box
    .getByLabel("Set name and tracklist")
    .fill(["00:00 Gamma - First Guest Tune", "04:00 Delta - Second Guest Tune"].join("\n"));
  await box.getByRole("button", { name: "Add this set" }).click();
  await expect(box.getByRole("status")).toContainText("saved for an editor to check");
});

test("a visitor adds a set with only its name and tracklist (no recording online)", async ({
  page,
}) => {
  await page.goto("/");
  const box = page.getByRole("region", { name: "Add a set or a tracklist" });
  await box
    .getByLabel("Set name and tracklist")
    .fill(
      [
        `Epsilon @ Warehouse Night ${run}`,
        "00:00 Gamma - Offline Tune One",
        "04:00 Delta - Offline Tune Two",
        "08:00 Zeta - Offline Tune Three",
      ].join("\n"),
    );
  await box.getByRole("button", { name: "Add this set" }).click();
  await expect(box.getByRole("status")).toContainText("saved for an editor to check");
  await expect(box.getByRole("status")).toContainText("3");
});

test("a member adds a set from a link; it waits as a draft for an editor", async ({ browser }) => {
  const link = `https://www.mixcloud.com/member-dj/member-night-${run}/`;
  const visitor = await browser.newPage();
  await visitor.goto(`/sets/new?url=${encodeURIComponent(link)}`);
  await expect(visitor.getByRole("button", { name: "Add this set" })).toBeVisible();
  await visitor.close();

  const page = await memberPage(browser);
  await page.goto(`/sets/new?url=${encodeURIComponent(link)}`);
  await page
    .getByLabel("Set name and tracklist")
    .fill(["00:00 Alpha - First Member Tune", "04:00 Beta - Second Member Tune"].join("\n"));
  await page.getByRole("button", { name: "Add this set" }).click();
  const done = page.getByRole("status");
  await expect(done).toContainText("saved for an editor to check");
  await expect(done).toContainText(new RegExp(`Member Night ${run}`, "i"));
  await expect(done).toContainText("2");
  // The same link again: no duplicate.
  await page.goto(`/sets/new?url=${encodeURIComponent(link)}`);
  await page.getByRole("button", { name: "Add this set" }).click();
  await expect(page.getByText("Someone already added this set")).toBeVisible();
  await page.context().close();

  const editor = await editorPage(browser);
  await editor.goto(`/admin/sets?q=${encodeURIComponent(`member night ${run}`)}`);
  await expect(editor.getByText(`Added by member ${member.name}`)).toBeVisible();
  await expect(
    editor.getByRole("row").filter({ hasText: new RegExp(`Member Night ${run}`, "i") }),
  ).toContainText("Draft");
  await editor.context().close();
});

test("the editor can make a member a moderator", async ({ browser }) => {
  const editor = await editorPage(browser);
  await editor.goto("/admin/users");
  await editor.getByLabel(`Role of ${member.name}`).selectOption("moderator");
  await expect(editor.getByLabel(`Role of ${member.name}`)).toHaveValue("moderator");
  await editor.context().close();

  const page = await memberPage(browser);
  await page.goto("/account");
  await page.getByRole("link", { name: "Moderation queue" }).click();
  await expect(page.getByRole("heading", { name: "Moderation", level: 1 })).toBeVisible();
  await page.screenshot({ path: "test-results/screens/stage09-queue.png", fullPage: true });
  await page.context().close();
});

test("a visitor reports a page and the editor sees it", async ({ browser, page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Legal" })
    .getByRole("link", { name: "Report a problem" })
    .click();
  await page.getByLabel("Page address").fill(`/search?q=report-${run}`);
  await page.getByLabel("Details").fill(`Report ${run}: the second track is by another artist.`);
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Thank you. Your report was received")).toBeVisible();

  const editor = await editorPage(browser);
  await editor.goto("/admin/reports");
  const item = editor.getByRole("listitem").filter({ hasText: `Report ${run}` });
  await expect(item).toBeVisible();
  await item.getByRole("button", { name: "Resolved" }).click();
  await expect(editor.getByRole("listitem").filter({ hasText: `Report ${run}` })).toHaveCount(0);
  await editor.context().close();
});

test("legal pages are linked and readable", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Legal" })
    .getByRole("link", { name: "Privacy" })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeVisible();
  await expect(page.getByRole("link", { name: "YouTube Terms of Service" })).toHaveAttribute(
    "href",
    "https://www.youtube.com/t/terms",
  );
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  await expect(page.getByRole("link", { name: "contact@taleofmusic.com" }).first()).toHaveAttribute(
    "href",
    "mailto:contact@taleofmusic.com",
  );
  await page.goto("/terms");
  await expect(page.getByRole("heading", { level: 1, name: "Terms of Use" })).toBeVisible();
});

test("a member can delete their account", async ({ browser }) => {
  const page = await memberPage(browser);
  await page.goto("/account/settings");
  const zone = page.getByRole("region", { name: "Delete your account" });
  await zone.getByLabel("Your password").fill("wrong-password-here");
  await zone.getByLabel("Type DELETE to confirm").fill("DELETE");
  await zone.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByText("The password is incorrect.")).toBeVisible();
  await zone.getByLabel("Your password").fill(member.password);
  await zone.getByLabel("Type DELETE to confirm").fill("DELETE");
  await zone.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/account=deleted/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/sign-in/);
  await page.context().close();
});

test("a visitor without an account sends an edit; it waits for a moderator", async ({ page }) => {
  await page.goto("/sets");
  await page.getByRole("link", { name: setTitle, exact: true }).first().click();
  await expect(page.locator("#suggest")).toContainText("No account needed");
  await page.getByRole("radio", { name: /Suggest an edit/ }).check();
  await page.getByLabel("Track in the tracklist").selectOption("1");
  await page.getByLabel("Title", { exact: true }).fill(`Visitor Fix ${run}`);
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(page.getByText(/A moderator will check your suggestion/)).toBeVisible();
});
