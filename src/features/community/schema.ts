import { z } from "zod";
import { parseTimestamp } from "@/features/set-editor/timestamps";
import { honeypot } from "@/features/accounts/schema";

export const SUBMISSION_KINDS = ["identification", "correction", "missing_track"] as const;
export type SubmissionKind = (typeof SUBMISSION_KINDS)[number];

export const submissionKindLabels: Record<SubmissionKind, string> = {
  identification: "Track ID",
  correction: "Edit",
  missing_track: "Missing track",
};

export const SUBMISSION_STATUSES = [
  "submitted",
  "under_review",
  "needs_evidence",
  "accepted",
  "rejected",
  "duplicate",
  /** Taken back by the person who sent it, while it was still open. */
  "withdrawn",
] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];
export const OPEN_STATUSES: readonly SubmissionStatus[] = [
  "submitted",
  "under_review",
  "needs_evidence",
];

export const statusLabels: Record<SubmissionStatus, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  needs_evidence: "Evidence requested",
  accepted: "Accepted",
  rejected: "Rejected",
  duplicate: "Duplicate",
  withdrawn: "Withdrawn",
};

const text = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`);

/** https links only; shown later as plain nofollow links. */
export const evidenceUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Use a full https:// link.");

/** Free text may mention a couple of links, not dozens (spam). */
const fewLinks = (value: string) => (value.match(/https?:\/\//gi) ?? []).length <= 2;

export const submissionSchema = z
  .object({
    setId: z.uuid(),
    kind: z.enum(SUBMISSION_KINDS),
    /** Row position in the tracklist (identification, correction). */
    position: z.coerce.number().int().min(1).max(1000).optional(),
    timestamp: text(10),
    artist: text(300),
    title: text(300),
    version: text(200),
    /** Required: how the person knows (a radio show, an official post, Shazam at 41:20…). */
    details: text(2000)
      .min(10, "Explain how you know, in a sentence (at least 10 characters).")
      .refine(fewLinks, "Use at most two links in the explanation."),
    evidenceUrl,
    website: honeypot,
  })
  .superRefine((value, ctx) => {
    if (value.timestamp && parseTimestamp(value.timestamp) === null) {
      ctx.addIssue({
        code: "custom",
        path: ["timestamp"],
        message: "Use m:ss or h:mm:ss, e.g. 41:20.",
      });
    }
    if (value.kind !== "missing_track" && !value.position) {
      ctx.addIssue({
        code: "custom",
        path: ["position"],
        message: "Choose the track in the tracklist.",
      });
    }
    if (value.kind === "missing_track" && !value.timestamp) {
      ctx.addIssue({
        code: "custom",
        path: ["timestamp"],
        message: "Say when the track plays, e.g. 41:20.",
      });
    }
    // An edit may change only the version or the time: empty artist/title keep the current ones.
    if (value.kind !== "correction" && !value.artist)
      ctx.addIssue({ code: "custom", path: ["artist"], message: "Fill in the artist." });
    if (value.kind !== "correction" && !value.title)
      ctx.addIssue({ code: "custom", path: ["title"], message: "Fill in the title." });
  });

export type SubmissionInput = z.input<typeof submissionSchema>;

/** Two "missing track" suggestions this close (in seconds) are the same suggestion. */
export const MISSING_TRACK_WINDOW_SECONDS = 15;

export const evidenceSchema = z
  .object({
    submissionId: z.uuid(),
    url: evidenceUrl,
    note: text(1000).refine(fewLinks, "Use at most two links in the note."),
  })
  .refine((value) => value.url || value.note, {
    path: ["note"],
    message: "Add a link or a note.",
  });

export const MODERATION_ACTIONS = [
  "accept",
  "reject",
  "ask_evidence",
  "under_review",
  "duplicate",
] as const;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

export const moderationActionLabels: Record<ModerationAction, string> = {
  accept: "Accept",
  reject: "Reject",
  ask_evidence: "Ask for evidence",
  under_review: "Mark under review",
  duplicate: "Mark duplicate",
};

export const moderationSchema = z
  .object({
    submissionId: z.uuid(),
    action: z.enum(MODERATION_ACTIONS),
    note: text(1000),
    duplicateOfId: z
      .uuid()
      .optional()
      .or(z.literal("").transform(() => undefined)),
    /** The moderator may correct the proposal before accepting it. */
    artist: text(300).optional(),
    title: text(300).optional(),
    version: text(200).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.action === "duplicate" && !value.duplicateOfId) {
      ctx.addIssue({
        code: "custom",
        path: ["duplicateOfId"],
        message: "Choose the original submission.",
      });
    }
    if ((value.action === "reject" || value.action === "ask_evidence") && !value.note) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "Tell the submitter why — the note is shown to them.",
      });
    }
  });

/** Which status each moderation action leads to. */
export const actionTargetStatus: Record<ModerationAction, SubmissionStatus> = {
  accept: "accepted",
  reject: "rejected",
  ask_evidence: "needs_evidence",
  under_review: "under_review",
  duplicate: "duplicate",
};
