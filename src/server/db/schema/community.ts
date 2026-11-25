import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { tracks } from "./catalog";
import { djSets, tracklistEntries } from "./dj-sets";
import { timestamps } from "./columns";

/**
 * Accounts, community submissions (tracklist corrections, missing tracks, ID identifications)
 * and their moderation. Every change of a submission is written to `submission_events`, so the
 * whole life cycle can be audited. Votes are opinions only: they never confirm anything.
 */

/** user: can submit and vote · moderator: can moderate · admin: can also manage roles. */
export const userRole = pgEnum("user_role", ["user", "moderator", "admin"]);
export const userStatus = pgEnum("user_status", ["active", "banned"]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Lowercase; used to sign in. Never shown publicly. */
    email: varchar("email", { length: 254 }).notNull(),
    displayName: varchar("display_name", { length: 60 }).notNull(),
    /** scrypt$N$r$p$salt$hash — see server/auth/password.ts. */
    passwordHash: text("password_hash").notNull(),
    role: userRole("role").notNull().default("user"),
    status: userStatus("status").notNull().default("active"),
    lastSignInAt: timestamp("last_sign_in_at", { withTimezone: true }),
    /** Set when the person opened a link sent to this address. */
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    /** Public profile page (/members/<slug>) — off unless the person turns it on. */
    profilePublic: boolean("profile_public").notNull().default(false),
    profileSlug: varchar("profile_slug", { length: 80 }),
    ...timestamps,
  },
  (t) => [
    unique("users_email_unique").on(t.email),
    unique("users_profile_slug_unique").on(t.profileSlug),
    check("users_email_lowercase", sql`${t.email} = lower(${t.email})`),
    check("users_display_name_not_blank", sql`length(trim(${t.displayName})) > 0`),
  ],
);

/** Server-side sessions. Only a SHA-256 hash of the cookie token is stored. */
export const sessions = pgTable(
  "sessions",
  {
    tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const submissionKind = pgEnum("submission_kind", [
  /** Fix artist/title/version/time of an existing row. */
  "correction",
  /** A track that is missing from the tracklist. */
  "missing_track",
  /** The ID (artist and title) of a row marked as unidentified — ID Hunter. */
  "identification",
]);

export const submissionStatus = pgEnum("submission_status", [
  "submitted",
  "under_review",
  "needs_evidence",
  "accepted",
  "rejected",
  "duplicate",
  "withdrawn",
]);

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: submissionKind("kind").notNull(),
    status: submissionStatus("status").notNull().default("submitted"),
    djSetId: uuid("dj_set_id")
      .notNull()
      .references(() => djSets.id, { onDelete: "cascade" }),
    /**
     * The row the submission is about. Rows are rewritten when an editor saves the set, so the
     * position and a snapshot of the row are kept as well, to find it again when accepting.
     */
    tracklistEntryId: uuid("tracklist_entry_id").references(() => tracklistEntries.id, {
      onDelete: "set null",
    }),
    targetPosition: integer("target_position"),
    targetSnapshot: varchar("target_snapshot", { length: 700 }),
    /** Where in the set the track plays (seconds). Required for ID and missing tracks. */
    startSeconds: integer("start_seconds"),
    proposedArtist: varchar("proposed_artist", { length: 300 }),
    proposedTitle: varchar("proposed_title", { length: 300 }),
    proposedVersion: varchar("proposed_version", { length: 200 }),
    /** Free-text explanation from the submitter (plain text, never rendered as HTML). */
    details: varchar("details", { length: 2000 }),
    /** NULL = sent by a visitor without an account (moderated like any other). */
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    duplicateOfId: uuid("duplicate_of_id").references((): AnyPgColumn => submissions.id, {
      onDelete: "set null",
    }),
    /** Normalised proposal, used to refuse the same submission twice. */
    fingerprint: varchar("fingerprint", { length: 200 }).notNull(),
    ...timestamps,
  },
  (t) => [
    check(
      "submissions_start_non_negative",
      sql`${t.startSeconds} IS NULL OR ${t.startSeconds} >= 0`,
    ),
    check(
      "submissions_duplicate_has_target",
      sql`${t.status} <> 'duplicate' OR ${t.duplicateOfId} IS NOT NULL`,
    ),
    check(
      "submissions_not_duplicate_of_self",
      sql`${t.duplicateOfId} IS NULL OR ${t.duplicateOfId} <> ${t.id}`,
    ),
    index("submissions_status_idx").on(t.status, t.createdAt),
    index("submissions_set_idx").on(t.djSetId),
    index("submissions_user_idx").on(t.userId, t.createdAt),
    index("submissions_fingerprint_idx").on(t.djSetId, t.fingerprint),
  ],
);

/** Evidence links and notes added by the submitter (e.g. a track ID video, a Shazam result). */
export const submissionEvidence = pgTable(
  "submission_evidence",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    /** https only; shown as a plain nofollow link. */
    url: varchar("url", { length: 2048 }),
    note: varchar("note", { length: 1000 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("submission_evidence_submission_idx").on(t.submissionId),
    check("submission_evidence_not_empty", sql`${t.url} IS NOT NULL OR ${t.note} IS NOT NULL`),
  ],
);

export const submissionAction = pgEnum("submission_action", [
  "created",
  "evidence_added",
  "status_changed",
]);

/** Audit log: who did what, when, and the note shown to the submitter. Append-only. */
export const submissionEvents = pgTable(
  "submission_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    action: submissionAction("action").notNull(),
    fromStatus: submissionStatus("from_status"),
    toStatus: submissionStatus("to_status"),
    /** NULL actor = the editor signed in with the editor password (no account). */
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    actorRole: userRole("actor_role"),
    /** Moderator's note to the submitter; visible in the submitter's history. */
    note: varchar("note", { length: 1000 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("submission_events_submission_idx").on(t.submissionId, t.createdAt)],
);

/** Community votes on a submission: +1 agree, -1 disagree. Shown as opinions only. */
export const submissionVotes = pgTable(
  "submission_votes",
  {
    submissionId: uuid("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    value: smallint("value").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "submission_votes_pk", columns: [t.submissionId, t.userId] }),
    check("submission_votes_value", sql`${t.value} IN (-1, 1)`),
  ],
);

export const reportReason = pgEnum("report_reason", [
  "copyright",
  "wrong_information",
  "personal_data",
  "abuse",
  "other",
]);
export const reportStatus = pgEnum("report_status", ["open", "resolved", "dismissed"]);

/**
 * Notices about content on the site (copyright, wrong facts, personal data, abuse) — the
 * notice-and-action channel. Anyone can send one; only the editor sees them.
 */
export const contentReports = pgTable(
  "content_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reason: reportReason("reason").notNull(),
    /** Page on this site the notice is about (path only, e.g. /sets/…). */
    pagePath: varchar("page_path", { length: 500 }).notNull(),
    details: varchar("details", { length: 4000 }).notNull(),
    /** Optional, for a reply. Deleted together with the report. */
    contactEmail: varchar("contact_email", { length: 254 }),
    reporterName: varchar("reporter_name", { length: 120 }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    status: reportStatus("status").notNull().default("open"),
    resolutionNote: varchar("resolution_note", { length: 1000 }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("content_reports_status_idx").on(t.status, t.createdAt),
    check("content_reports_path", sql`${t.pagePath} ~ '^/'`),
  ],
);

export const emailTokenPurpose = pgEnum("email_token_purpose", [
  "sign_in",
  "verify_email",
  "reset_password",
  "change_email",
]);

/**
 * One-time links sent by email. Only a SHA-256 hash of the token is stored; a token works once
 * and only until it expires.
 */
export const emailTokens = pgTable(
  "email_tokens",
  {
    tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
    purpose: emailTokenPurpose("purpose").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** For change_email: the new address (becomes the account email when the link is opened). */
    newEmail: varchar("new_email", { length: 254 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("email_tokens_user_idx").on(t.userId, t.purpose)],
);

export const mediaPlatform = pgEnum("media_platform", [
  "beatport",
  "spotify",
  "apple_music",
  "youtube",
  "soundcloud",
  "bandcamp",
  "traxsource",
]);
export const mediaLinkStatus = pgEnum("media_link_status", ["pending", "accepted", "rejected"]);

/**
 * Links to where a verified track can be heard or bought, added by members. Shown publicly only
 * after a moderator accepts them. The server never fetches these addresses.
 */
export const trackMediaLinks = pgTable(
  "track_media_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    trackId: uuid("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    platform: mediaPlatform("platform").notNull(),
    url: varchar("url", { length: 500 }).notNull(),
    status: mediaLinkStatus("status").notNull().default("pending"),
    /** The set the member was looking at (context for the moderator). */
    djSetId: uuid("dj_set_id").references(() => djSets.id, { onDelete: "set null" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("track_media_links_track_url_unique").on(t.trackId, t.url),
    index("track_media_links_status_idx").on(t.status, t.createdAt),
  ],
);

/**
 * A set a member added from a link. The set itself is saved as a draft (never published
 * automatically); this row records who suggested it so editors can see and credit it.
 */
export const setSubmissions = pgTable(
  "set_submissions",
  {
    djSetId: uuid("dj_set_id")
      .primaryKey()
      .references(() => djSets.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("set_submissions_user_idx").on(t.userId, t.createdAt)],
);
