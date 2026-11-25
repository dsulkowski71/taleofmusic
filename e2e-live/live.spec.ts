import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Live-site checks. Read-only: nothing here creates accounts, sets, likes or plays.
 * Each test name says what a visitor would notice if it failed.
 */

const PUBLIC_PAGES = [
  "/",
  "/sets",
  "/artists",
  "/tracks",
  "/festivals",
  "/events",
  "/charts",
  "/discover",
  "/id-hunter",
  "/search?q=trance",
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/sets/new",
  "/sets/new?url=https%3A%2F%2Fwww.mixcloud.com%2Fcybermauz%2Fcybermauz-in-the-mix-514-trance-session-xl%2F",
  "/report",
  "/privacy",
  "/terms",
];

const indexable = process.env.LIVE_EXPECT_INDEXABLE === "true";

/** Collects browser errors and failed same-site requests while a page is open. */
function watch(page: Page) {
  const problems: string[] = [];
  const host = new URL(test.info().project.use.baseURL ?? "https://taleofmusic.com").host;
  page.on("pageerror", (error) => problems.push(`script error: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.host === host && response.status() >= 400) {
      problems.push(`${response.status()} ${url.pathname}${url.search}`);
    }
  });
  return problems;
}

test.describe("server and database", () => {
  test("health check answers and the database is reachable", async ({ request }) => {
    const basic = await request.get("/api/health");
    expect(basic.status()).toBe(200);
    const db = await request.get("/api/health?check=db");
    const body = (await db.json()) as Record<string, unknown>;
    test.info().annotations.push({ type: "health", description: JSON.stringify(body) });
    expect(db.status(), JSON.stringify(body)).toBe(200);
    expect(JSON.stringify(body)).toContain("ok");
  });

  test("the home page answers within 3 seconds", async ({ request }) => {
    const timings: number[] = [];
    for (let i = 0; i < 3; i++) {
      const started = Date.now();
      const response = await request.get("/");
      expect(response.status()).toBe(200);
      timings.push(Date.now() - started);
    }
    test.info().annotations.push({ type: "timings-ms", description: timings.join(", ") });
    expect(Math.min(...timings)).toBeLessThan(3000);
  });
});

test.describe("every public page opens without errors", () => {
  for (const path of PUBLIC_PAGES) {
    test(`${path} @mobile`, async ({ page }) => {
      const problems = watch(page);
      const response = await page.goto(path, { waitUntil: "networkidle" });
      expect(response?.status(), path).toBe(200);
      await expect(page.locator("h1").first()).toBeVisible();
      await expect(page.locator("header")).toBeVisible();
      await expect(page.locator("footer")).toBeVisible();
      // No sideways scrolling on any screen size.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, "page is wider than the screen").toBeLessThanOrEqual(1);
      expect(problems, problems.join("\n")).toEqual([]);
    });
  }
});

test.describe("links", () => {
  test("every link on the site leads to a working page", async ({ page, request }) => {
    test.setTimeout(240_000);
    const base = new URL(test.info().project.use.baseURL ?? "https://taleofmusic.com");
    const queue = ["/"];
    const seen = new Set<string>(queue);
    const broken: string[] = [];
    let visited = 0;
    while (queue.length > 0 && visited < 120) {
      const path = queue.shift()!;
      visited++;
      const response = await page.goto(path, { waitUntil: "domcontentloaded" });
      if (!response || response.status() >= 400) {
        broken.push(`${response?.status() ?? "no answer"} ${path}`);
        continue;
      }
      const hrefs = await page.$$eval("a[href]", (links) =>
        links.map((a) => (a as HTMLAnchorElement).href),
      );
      for (const href of hrefs) {
        const url = new URL(href);
        if (url.host !== base.host) continue;
        // Skip admin (needs a password) and sign-out style actions.
        if (url.pathname.startsWith("/admin") || url.pathname.startsWith("/api")) continue;
        const key = url.pathname + url.search;
        if (!seen.has(key)) {
          seen.add(key);
          queue.push(key);
        }
      }
    }
    // Pages found but not visited in the crawl: at least make sure they answer.
    for (const path of queue.slice(0, 80)) {
      const response = await request.get(path);
      if (response.status() >= 400) broken.push(`${response.status()} ${path}`);
    }
    test
      .info()
      .annotations.push({ type: "links", description: `${seen.size} found, ${visited} opened` });
    expect(broken, broken.join("\n")).toEqual([]);
  });

  test("an unknown address shows the not-found page with status 404", async ({ page }) => {
    const response = await page.goto("/this-page-does-not-exist-123");
    expect(response?.status()).toBe(404);
    await expect(page.locator("h1").first()).toBeVisible();
    const set = await page.goto("/sets/no-such-set-123");
    expect(set?.status()).toBe(404);
  });
});

test.describe("addresses and security", () => {
  test("http and www lead to https://taleofmusic.com", async ({ request }) => {
    for (const url of [
      "http://taleofmusic.com/",
      "https://www.taleofmusic.com/",
      "http://www.taleofmusic.com/",
    ]) {
      const response = await request.get(url, { maxRedirects: 5 });
      expect(response.status(), url).toBe(200);
      expect(new URL(response.url()).origin, url).toBe("https://taleofmusic.com");
    }
  });

  test("security headers are sent", async ({ request }) => {
    const response = await request.get("/");
    const headers = response.headers();
    expect(headers["strict-transport-security"]).toContain("max-age=");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(headers["referrer-policy"]).toBeTruthy();
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("the editor panel asks for a password", async ({ request }) => {
    for (const path of ["/admin", "/admin/sets", "/admin/system", "/admin/users"]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(401);
      expect(response.headers()["www-authenticate"], path).toContain("Basic");
    }
    const wrong = await request.get("/admin", {
      maxRedirects: 0,
      headers: { Authorization: `Basic ${Buffer.from("admin:wrong-password").toString("base64")}` },
    });
    expect(wrong.status()).toBe(401);
  });

  test("member pages send visitors to sign in; moderation stays hidden", async ({ page }) => {
    for (const path of ["/account", "/account/saved", "/account/settings"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/sign-in/);
    }
    const moderation = await page.goto("/moderation");
    expect(moderation?.status()).toBe(404);
  });

  test("maintenance cannot be started without the token", async ({ request }) => {
    const response = await request.post("/api/maintenance", { maxRedirects: 0 });
    expect([401, 403, 404, 503]).toContain(response.status());
  });

  test("plays from other websites are ignored", async ({ request }) => {
    const response = await request.post("/api/views", {
      headers: { Origin: "https://example.org", "Content-Type": "application/json" },
      data: { setId: "00000000-0000-4000-8000-000000000000" },
    });
    expect(response.status()).toBe(204);
  });

  test("private files are not served", async ({ request }) => {
    for (const path of [
      "/.env",
      "/.env.production",
      "/.env.production.local",
      "/launcher.js",
      "/package.json",
      "/releases/",
      "/certs/prod-ca-2021.crt",
      "/.git/config",
      "/server.js",
    ]) {
      // Followed to the end: a redirect (e.g. trailing slash) must not lead to the file.
      const response = await request.get(path);
      expect(response.status(), path).toBeGreaterThanOrEqual(400);
    }
  });
});

test.describe("search engines", () => {
  test("robots.txt and sitemap.xml are served", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.status()).toBe(200);
    const text = await robots.text();
    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).toContain("<urlset");
    if (indexable) {
      expect(text).toContain("Sitemap:");
      expect(text).not.toMatch(/Disallow: \/\s*$/m);
    } else {
      expect(text).toMatch(/Disallow: \/\s*$/m);
    }
  });

  test("pages carry the right indexing tag, title, description and canonical", async ({ page }) => {
    for (const path of ["/", "/sets", "/artists", "/charts", "/privacy"]) {
      await page.goto(path);
      const robots = await page.locator('meta[name="robots"]').getAttribute("content");
      if (indexable) expect(robots ?? "index", path).not.toContain("noindex");
      else expect(robots, path).toContain("noindex");
      expect(await page.title(), path).toMatch(/\S/);
      expect(await page.locator('meta[name="description"]').getAttribute("content"), path).toMatch(
        /\S{10,}/,
      );
      const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
      expect(canonical, path).toContain("https://taleofmusic.com");
      expect(await page.locator('meta[property="og:title"]').count(), path).toBeGreaterThan(0);
    }
  });

  test("structured data on the home page is valid JSON", async ({ page }) => {
    await page.goto("/");
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    for (const block of blocks) expect(() => JSON.parse(block)).not.toThrow();
  });
});

test.describe("using the site", () => {
  test("search finds results as you type and on the results page", async ({ page, request }) => {
    const api = await request.get("/api/search?q=tr");
    expect(api.status()).toBe(200);
    await page.goto("/");
    const box = page.getByRole("search").first().locator("input").first();
    await box.fill("trance");
    await box.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=trance/);
    await expect(page.locator("h1").first()).toBeVisible();
  });

  test("a pasted Mixcloud link is recognised and visitors are asked to sign in", async ({
    page,
  }) => {
    await page.goto("/sets/new");
    const box = page.getByLabel("Paste a link to a DJ set");
    await box.fill(
      "https://www.mixcloud.com/cybermauz/cybermauz-in-the-mix-514-trance-session-xl/",
    );
    await box.press("Enter");
    await expect(page.getByText(/Mixcloud/).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sign in to add this set" })).toBeVisible();
  });

  test("the sign-in form refuses a wrong password with a clear message", async ({ page }) => {
    await page.goto("/sign-in");
    const form = page
      .locator("main form")
      .filter({ has: page.locator('input[type="password"]') })
      .first();
    await form.locator('input[type="email"]').fill("nobody-live-check@example.com");
    await form.locator('input[type="password"]').fill("not-the-password-123");
    await form.getByRole("button").last().click();
    await expect(
      page
        .getByText("Email or password is incorrect.")
        .first(),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("a set page shows its tracklist and player (when sets exist)", async ({ page }) => {
    await page.goto("/sets");
    const first = page.locator('a[href^="/sets/"]:not([href="/sets/new"])').first();
    test.skip((await first.count()) === 0, "no published sets yet");
    const problems = watch(page);
    await first.click();
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: /tracklist/i }).first()).toBeVisible();
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) expect(() => JSON.parse(block)).not.toThrow();
    expect(
      problems.filter((p) => !p.startsWith("console")),
      problems.join("\n"),
    ).toEqual([]);
  });

  test("static files are cached by browsers", async ({ page, request }) => {
    await page.goto("/");
    const script = await page.locator('script[src*="/_next/static/"]').first().getAttribute("src");
    expect(script).toBeTruthy();
    const response = await request.get(script!);
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("immutable");
    const logo = await request.get("/brand/taleofmusic-logo-dark.png");
    expect(logo.status()).toBe(200);
  });
});

test.describe("accessibility", () => {
  for (const path of ["/", "/sets", "/charts", "/sign-in", "/sets/new"]) {
    test(`${path} passes automatic accessibility checks @mobile`, async ({ page }) => {
      await page.goto(path, { waitUntil: "networkidle" });
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      const summary = results.violations.map(
        (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
      );
      expect(summary, summary.join("\n")).toEqual([]);
    });
  }
});

test.describe("screenshots", () => {
  for (const path of ["/", "/sets", "/charts", "/sets/new"]) {
    test(`screenshot ${path} @mobile`, async ({ page }, info) => {
      await page.goto(path, { waitUntil: "networkidle" });
      const name = `${info.project.name}-${path.replace(/\W+/g, "-").replace(/^-|-$/g, "") || "home"}.png`;
      await page.screenshot({ path: `test-results/live-shots/${name}`, fullPage: true });
    });
  }
});
