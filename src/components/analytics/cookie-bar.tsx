"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CONSENT_KEY, TAG_HOST } from "@/components/analytics/google-tag";

type Gtag = (...args: unknown[]) => void;

/** Fired by "Cookie settings" in the footer: shows the bar again. */
export const COOKIE_SETTINGS_EVENT = "tom:cookie-settings";

/**
 * Asks whether statistics and advertising cookies may be used: by itself only where the law
 * needs consent first, and anywhere from "Cookie settings". The answer is kept in this browser.
 */
export function CookieBar() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (location.hostname !== TAG_HOST) return;
    // Set by the Google tag script in <head>: whether this region needs consent first.
    const consent = (
      window as unknown as { __tomConsent?: { optIn: boolean; saved: string | null } }
    ).__tomConsent;
    if (consent?.optIn && consent.saved === null) queueMicrotask(() => setOpen(true));
    const reopen = () => setOpen(true);
    window.addEventListener(COOKIE_SETTINGS_EVENT, reopen);
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, reopen);
  }, []);

  function choose(granted: boolean) {
    const value = granted ? "granted" : "denied";
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch {
      // ignore
    }
    const gtag = (window as unknown as { gtag?: Gtag }).gtag;
    gtag?.("consent", "update", {
      ad_storage: value,
      ad_user_data: value,
      ad_personalization: value,
      analytics_storage: value,
    });
    setOpen(false);
  }

  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-label="Cookies"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-xl border border-border bg-background p-4 shadow-lg sm:flex sm:items-center sm:gap-4"
    >
      <p className="text-sm">
        We&apos;d like to use Google cookies to measure visits and improve the site.{" "}
        <Link href="/privacy" className="font-semibold underline">
          Privacy
        </Link>
      </p>
      <div className="mt-3 flex shrink-0 gap-2 sm:mt-0">
        <button
          type="button"
          onClick={() => choose(false)}
          className="rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-muted"
        >
          Reject
        </button>
        <button
          type="button"
          onClick={() => choose(true)}
          className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          Accept
        </button>
      </div>
    </div>
  );
}

/** "Cookie settings" link for the footer. */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT))}
    >
      Cookie settings
    </button>
  );
}
