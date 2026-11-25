import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect } from "@playwright/test";

/** Same folder as MAIL_OUTBOX_DIR in playwright.config.ts: test emails are files, never sent. */
const OUTBOX = process.env.MAIL_OUTBOX_DIR ?? path.join(process.cwd(), "test-results", "outbox");

type Mail = { to: string; subject: string; text: string };

/** Waits for the newest email to `to` whose subject matches, and returns the link in it. */
export async function latestLink(to: string, subject: RegExp): Promise<string> {
  let found: Mail | undefined;
  await expect
    .poll(
      async () => {
        const names = (await readdir(OUTBOX).catch(() => [] as string[])).sort().reverse();
        for (const name of names) {
          const mail = JSON.parse(await readFile(path.join(OUTBOX, name), "utf8")) as Mail;
          if (mail.to === to && subject.test(mail.subject)) {
            found = mail;
            return true;
          }
        }
        return false;
      },
      { timeout: 10_000 },
    )
    .toBe(true);
  const link = found?.text.match(/https?:\/\/\S+\/auth\/link\?\S+/)?.[0];
  if (!link) throw new Error(`No link in "${found?.subject}"`);
  // The site URL in emails is the configured one; tests open it on the test server.
  const url = new URL(link);
  return `${url.pathname}${url.search}`;
}
