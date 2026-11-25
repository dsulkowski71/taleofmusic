import { z } from "zod";
import { honeypot } from "@/features/accounts/schema";

export const REPORT_REASONS = [
  "copyright",
  "wrong_information",
  "personal_data",
  "abuse",
  "other",
] as const;

export const reportReasonLabels: Record<(typeof REPORT_REASONS)[number], string> = {
  copyright: "Copyright or other rights",
  wrong_information: "Wrong information",
  personal_data: "Personal data",
  abuse: "Abuse or spam",
  other: "Something else",
};

/** Accepts a full URL of this site or a path; stores the path only. */
export function toSitePath(value: string, siteUrl: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed, siteUrl);
    if (url.origin !== new URL(siteUrl).origin) return null;
    return `${url.pathname}${url.search}`.slice(0, 500);
  } catch {
    return null;
  }
}

export const reportSchema = z.object({
  reason: z.enum(REPORT_REASONS),
  page: z.string().trim().min(1, "Paste the address of the page.").max(2048),
  details: z
    .string()
    .trim()
    .min(20, "Describe the problem in a few sentences (at least 20 characters).")
    .max(4000, "Use at most 4000 characters.")
    .refine((value) => (value.match(/https?:\/\//gi) ?? []).length <= 5, "Use at most five links."),
  name: z.string().trim().max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .refine(
      (value) => !value || z.email().safeParse(value).success,
      "Enter a valid email address, or leave it empty.",
    ),
  /** Copyright notices: a statement of good faith, as notice-and-action rules expect. */
  goodFaith: z.string().optional(),
  website: honeypot,
});
