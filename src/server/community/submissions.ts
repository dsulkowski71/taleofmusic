import { z } from "zod";
import { and, asc, count, desc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import {
  actionTargetStatus,
  evidenceSchema,
  moderationSchema,
  MISSING_TRACK_WINDOW_SECONDS,
  OPEN_STATUSES,
  submissionSchema,
  type SubmissionKind,
  type SubmissionStatus,
} from "@/features/community/schema";
import { parseTimestamp } from "@/features/set-editor/timestamps";
import { normalizeName } from "@/lib/text/normalize";
import {
  djSets,
  submissionEvents,
  submissionEvidence,
  submissions,
  submissionVotes,
  tracklistEntries,
  users,
} from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { applyEntryChange, entrySnapshot } from "@/server/sets/set-service";

/**
 * Community submissions and their moderation. Every status change is written to the audit log
 * with the actor and the note shown to the submitter. Community votes are opinions: they are
 * displayed, never used to change a status or confirm a track.
 */

export const SUBMISSIONS_PER_HOUR = 10;
export const MAX_EVIDENCE_ITEMS = 10;

type Actor = { userId: string | null; role: "user" | "moderator" | "admin" };
type Fail = { ok: false; message: string; field?: string };

function firstIssue(error: { issues: { message: string; path: PropertyKey[] }[] }): Fail {
  const issue = error.issues[0];
  return {
    ok: false,
    message: issue?.message ?? "Check the form.",
    field: String(issue?.path[0] ?? ""),
  };
}

const isOpen = (status: SubmissionStatus) => OPEN_STATUSES.includes(status);

/* ---------- Submitting ---------- */

/** `user` is null for a visitor without an account (limited per network by the caller). */
export async function createSubmission(
  db: DbExecutor,
  user: { id: string } | null,
  input: unknown,
): Promise<{ ok: true; submissionId: string } | Fail> {
  const parsed = submissionSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const value = parsed.data;

  const [recent] = !user
    ? [{ n: 0 }]
    : await db
        .select({ n: count() })
        .from(submissions)
        .where(
          and(
            eq(submissions.userId, user.id),
            gt(submissions.createdAt, sql`now() - interval '1 hour'`),
          ),
        );
  if ((recent?.n ?? 0) >= SUBMISSIONS_PER_HOUR) {
    return {
      ok: false,
      message: "You've sent a lot of suggestions in the last hour. Try again later.",
    };
  }

  const [set] = await db
    .select({ id: djSets.id, visibility: djSets.visibility })
    .from(djSets)
    .where(eq(djSets.id, value.setId));
  if (!set || set.visibility !== "published")
    return { ok: false, message: "This set isn't available." };

  let entry: typeof tracklistEntries.$inferSelect | undefined;
  if (value.kind !== "missing_track") {
    [entry] = await db
      .select()
      .from(tracklistEntries)
      .where(
        and(
          eq(tracklistEntries.djSetId, set.id),
          eq(tracklistEntries.position, value.position ?? 0),
        ),
      );
    if (!entry)
      return { ok: false, field: "position", message: "That track is no longer in the tracklist." };
    if (value.kind === "identification" && entry.identification !== "unidentified") {
      return {
        ok: false,
        field: "position",
        message: "That track is not marked as ID. Suggest a correction instead.",
      };
    }
    if (entry.officiallyConfirmed) {
      return {
        ok: false,
        field: "position",
        message: "That track was confirmed by the artist or label.",
      };
    }
  }

  const startSeconds = value.timestamp
    ? parseTimestamp(value.timestamp)
    : (entry?.startSeconds ?? null);

  // An edit can leave artist or title empty to keep the current one.
  const current = value.kind === "correction" ? entry : undefined;
  const artist = value.artist || (current?.rawArtist ?? "");
  const title = value.title || (current?.rawTitle ?? "");
  const version = value.version || (current?.rawVersion ?? "");
  if (!artist) return { ok: false, field: "artist", message: "Fill in the artist." };
  if (!title) return { ok: false, field: "title", message: "Fill in the title." };
  if (
    current &&
    normalizeName(artist) === normalizeName(current.rawArtist ?? "") &&
    normalizeName(title) === normalizeName(current.rawTitle ?? "") &&
    normalizeName(version) === normalizeName(current.rawVersion ?? "") &&
    startSeconds === current.startSeconds
  ) {
    return {
      ok: false,
      field: "artist",
      message: "Change at least one thing: artist, title, version or time.",
    };
  }

  if (value.kind === "missing_track" && startSeconds !== null) {
    const [near] = await db
      .select({ id: submissions.id })
      .from(submissions)
      .where(
        and(
          eq(submissions.djSetId, set.id),
          eq(submissions.kind, "missing_track"),
          inArray(submissions.status, [...OPEN_STATUSES, "accepted"]),
          sql`abs(${submissions.startSeconds} - ${startSeconds}) <= ${MISSING_TRACK_WINDOW_SECONDS}`,
        ),
      )
      .limit(1);
    if (near) {
      return {
        ok: false,
        field: "timestamp",
        message: `A missing track within ${MISSING_TRACK_WINDOW_SECONDS} seconds of this time was already suggested. You can vote for it instead.`,
      };
    }
  }

  const fingerprint = normalizeName(
    [value.kind, entry?.position ?? startSeconds ?? "", artist, title, version].join(" "),
  ).slice(0, 200);
  const [same] = await db
    .select({ id: submissions.id })
    .from(submissions)
    .where(
      and(
        eq(submissions.djSetId, set.id),
        eq(submissions.fingerprint, fingerprint),
        inArray(submissions.status, [...OPEN_STATUSES, "accepted"]),
      ),
    );
  if (same) {
    return {
      ok: false,
      message: "Someone already suggested exactly this. You can vote for it instead.",
    };
  }

  const [created] = await db
    .insert(submissions)
    .values({
      kind: value.kind,
      djSetId: set.id,
      tracklistEntryId: entry?.id ?? null,
      targetPosition: entry?.position ?? null,
      targetSnapshot: entry ? entrySnapshot(entry) : null,
      startSeconds,
      proposedArtist: artist,
      proposedTitle: title,
      proposedVersion: version || null,
      details: value.details || null,
      userId: user?.id ?? null,
      fingerprint,
    })
    .returning({ id: submissions.id });
  if (!created) throw new Error("Could not save the submission.");
  await db.insert(submissionEvents).values({
    submissionId: created.id,
    action: "created",
    toStatus: "submitted",
    actorUserId: user?.id ?? null,
    actorRole: "user",
  });
  if (value.evidenceUrl) {
    await db
      .insert(submissionEvidence)
      .values({ submissionId: created.id, url: value.evidenceUrl });
  }
  return { ok: true, submissionId: created.id };
}

export async function addEvidence(
  db: DbExecutor,
  user: { id: string },
  input: unknown,
): Promise<{ ok: true } | Fail> {
  const parsed = evidenceSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const [submission] = await db
    .select()
    .from(submissions)
    .where(and(eq(submissions.id, parsed.data.submissionId), eq(submissions.userId, user.id)));
  if (!submission) return { ok: false, message: "Submission not found." };
  if (!isOpen(submission.status)) {
    return { ok: false, message: "This submission is closed — evidence can't be added any more." };
  }
  const [items] = await db
    .select({ n: count() })
    .from(submissionEvidence)
    .where(eq(submissionEvidence.submissionId, submission.id));
  if ((items?.n ?? 0) >= MAX_EVIDENCE_ITEMS) {
    return {
      ok: false,
      message: `A submission can have at most ${MAX_EVIDENCE_ITEMS} pieces of evidence.`,
    };
  }
  await db.insert(submissionEvidence).values({
    submissionId: submission.id,
    url: parsed.data.url || null,
    note: parsed.data.note || null,
  });
  // New evidence after a request puts the submission back in front of moderators.
  const toStatus = submission.status === "needs_evidence" ? "under_review" : submission.status;
  if (toStatus !== submission.status) {
    await db.update(submissions).set({ status: toStatus }).where(eq(submissions.id, submission.id));
  }
  await db.insert(submissionEvents).values({
    submissionId: submission.id,
    action: "evidence_added",
    fromStatus: submission.status,
    toStatus,
    actorUserId: user.id,
    actorRole: "user",
  });
  return { ok: true };
}

/**
 * The submitter takes back an open submission. Nothing in the tracklist changes; the history
 * keeps the step. Closed submissions (accepted, rejected…) can't be withdrawn.
 */
export async function withdrawSubmission(
  db: DbExecutor,
  user: { id: string },
  submissionId: string,
): Promise<{ ok: true } | Fail> {
  if (!z.uuid().safeParse(submissionId).success) {
    return { ok: false, message: "Submission not found." };
  }
  const [submission] = await db
    .select()
    .from(submissions)
    .where(and(eq(submissions.id, submissionId), eq(submissions.userId, user.id)))
    .for("update");
  if (!submission) return { ok: false, message: "Submission not found." };
  if (!isOpen(submission.status)) {
    return { ok: false, message: "This submission is already closed." };
  }
  await db
    .update(submissions)
    .set({ status: "withdrawn" })
    .where(eq(submissions.id, submission.id));
  await db.insert(submissionEvents).values({
    submissionId: submission.id,
    action: "status_changed",
    fromStatus: submission.status,
    toStatus: "withdrawn",
    actorUserId: user.id,
    actorRole: "user",
    note: "Withdrawn by the submitter.",
  });
  return { ok: true };
}

/** +1 / -1, or 0 to remove the vote. Own submissions and closed ones can't be voted on. */
export async function voteOnSubmission(
  db: DbExecutor,
  user: { id: string },
  submissionId: string,
  value: -1 | 0 | 1,
): Promise<{ ok: true } | Fail> {
  const [submission] = await db.select().from(submissions).where(eq(submissions.id, submissionId));
  if (!submission || !isOpen(submission.status)) return { ok: false, message: "Voting is closed." };
  if (submission.userId === user.id)
    return { ok: false, message: "You can't vote on your own suggestion." };
  if (value === 0) {
    await db
      .delete(submissionVotes)
      .where(
        and(eq(submissionVotes.submissionId, submissionId), eq(submissionVotes.userId, user.id)),
      );
  } else {
    await db
      .insert(submissionVotes)
      .values({ submissionId, userId: user.id, value })
      .onConflictDoUpdate({
        target: [submissionVotes.submissionId, submissionVotes.userId],
        set: { value, createdAt: new Date() },
      });
  }
  return { ok: true };
}

/* ---------- Reading ---------- */

export type SubmissionSummary = {
  id: string;
  kind: SubmissionKind;
  status: SubmissionStatus;
  set: { id: string; slug: string; title: string; visibility: string };
  position: number | null;
  startSeconds: number | null;
  snapshot: string | null;
  proposal: { artist: string; title: string; version: string | null };
  details: string | null;
  /** id is null for a visitor without an account. */
  submitter: { id: string | null; displayName: string; profileSlug: string | null };
  votes: { up: number; down: number };
  duplicateOfId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const summaryFields = {
  id: submissions.id,
  kind: submissions.kind,
  status: submissions.status,
  setId: djSets.id,
  setSlug: djSets.slug,
  setTitle: djSets.displayTitle,
  setVisibility: djSets.visibility,
  position: submissions.targetPosition,
  startSeconds: submissions.startSeconds,
  snapshot: submissions.targetSnapshot,
  artist: submissions.proposedArtist,
  title: submissions.proposedTitle,
  version: submissions.proposedVersion,
  details: submissions.details,
  userId: users.id,
  displayName: sql<string>`COALESCE(${users.displayName}, 'a visitor')`,
  /** Public profile address, only when the member made the profile public. */
  profileSlug: sql<string | null>`CASE WHEN ${users.profilePublic} THEN ${users.profileSlug} END`,
  duplicateOfId: submissions.duplicateOfId,
  createdAt: submissions.createdAt,
  updatedAt: submissions.updatedAt,
  up: sql<number>`(SELECT COUNT(*) FROM submission_votes v WHERE v.submission_id = "submissions"."id" AND v.value = 1)`.mapWith(
    Number,
  ),
  down: sql<number>`(SELECT COUNT(*) FROM submission_votes v WHERE v.submission_id = "submissions"."id" AND v.value = -1)`.mapWith(
    Number,
  ),
};

function baseQuery(db: DbExecutor) {
  return db
    .select(summaryFields)
    .from(submissions)
    .innerJoin(djSets, eq(djSets.id, submissions.djSetId))
    .leftJoin(users, eq(users.id, submissions.userId));
}

type SummaryRow = Awaited<ReturnType<typeof baseQuery>>[number];

function toSummary(r: SummaryRow): SubmissionSummary {
  return {
    id: r.id,
    kind: r.kind,
    status: r.status,
    set: { id: r.setId, slug: r.setSlug, title: r.setTitle, visibility: r.setVisibility },
    position: r.position,
    startSeconds: r.startSeconds,
    snapshot: r.snapshot,
    proposal: { artist: r.artist ?? "", title: r.title ?? "", version: r.version },
    details: r.details,
    submitter: { id: r.userId, displayName: r.displayName, profileSlug: r.profileSlug },
    votes: { up: r.up, down: r.down },
    duplicateOfId: r.duplicateOfId,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export const QUEUE_PAGE_SIZE = 50;

/** Moderation queues: IDs, and edits with missing tracks (they need different checks). */
export const MODERATION_QUEUES = ["all", "ids", "edits"] as const;
export type ModerationQueueName = (typeof MODERATION_QUEUES)[number];
const queueKinds: Record<ModerationQueueName, SubmissionKind[]> = {
  all: ["identification", "correction", "missing_track"],
  ids: ["identification"],
  edits: ["correction", "missing_track"],
};

type Paged<T> = T[] & { hasMore: boolean };
function paged<T>(rows: T[], size: number): Paged<T> {
  return Object.assign(rows.slice(0, size), { hasMore: rows.length > size });
}

export async function listUserSubmissions(
  db: DbExecutor,
  userId: string,
  options: { page?: number } = {},
): Promise<Paged<SubmissionSummary>> {
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const rows = await baseQuery(db)
    .where(eq(submissions.userId, userId))
    .orderBy(desc(submissions.updatedAt), desc(submissions.id))
    .limit(QUEUE_PAGE_SIZE + 1)
    .offset((page - 1) * QUEUE_PAGE_SIZE);
  return paged(rows.map(toSummary), QUEUE_PAGE_SIZE);
}

export async function listModerationQueue(
  db: DbExecutor,
  filter: {
    status?: SubmissionStatus | "open";
    queue?: ModerationQueueName;
    /** Set title, proposed artist or title. */
    q?: string;
    page?: number;
  } = {},
): Promise<Paged<SubmissionSummary>> {
  const status = filter.status ?? "open";
  const page = Math.max(1, Math.floor(filter.page ?? 1));
  const q = normalizeName(filter.q ?? "").slice(0, 100);
  const like = `%${q}%`;
  const rows = await baseQuery(db)
    .where(
      and(
        status === "open"
          ? inArray(submissions.status, [...OPEN_STATUSES])
          : eq(submissions.status, status),
        inArray(submissions.kind, queueKinds[filter.queue ?? "all"]),
        q
          ? sql`(${djSets.displayTitleNormalized} LIKE ${like} OR lower(coalesce(${submissions.proposedArtist}, '') || ' ' || coalesce(${submissions.proposedTitle}, '')) LIKE ${like})`
          : undefined,
      ),
    )
    // Oldest open items first, so nothing waits forever.
    .orderBy(
      status === "open" ? asc(submissions.createdAt) : desc(submissions.updatedAt),
      asc(submissions.id),
    )
    .limit(QUEUE_PAGE_SIZE + 1)
    .offset((page - 1) * QUEUE_PAGE_SIZE);
  return paged(rows.map(toSummary), QUEUE_PAGE_SIZE);
}

export type SubmissionDetail = SubmissionSummary & {
  evidence: { id: string; url: string | null; note: string | null; createdAt: Date }[];
  events: {
    id: string;
    action: string;
    fromStatus: SubmissionStatus | null;
    toStatus: SubmissionStatus | null;
    actor: string;
    note: string | null;
    createdAt: Date;
  }[];
  /** Other submissions for the same set (candidates for "duplicate of"). */
  siblings: { id: string; label: string; status: SubmissionStatus }[];
};

export async function getSubmissionDetail(
  db: DbExecutor,
  id: string,
  options: { userId?: string } = {},
): Promise<SubmissionDetail | null> {
  const [row] = await baseQuery(db).where(
    and(
      eq(submissions.id, id),
      options.userId ? eq(submissions.userId, options.userId) : undefined,
    ),
  );
  if (!row) return null;
  const summary = toSummary(row);
  const evidence = await db
    .select({
      id: submissionEvidence.id,
      url: submissionEvidence.url,
      note: submissionEvidence.note,
      createdAt: submissionEvidence.createdAt,
    })
    .from(submissionEvidence)
    .where(eq(submissionEvidence.submissionId, id))
    .orderBy(asc(submissionEvidence.createdAt));
  const eventRows = await db
    .select({
      id: submissionEvents.id,
      action: submissionEvents.action,
      fromStatus: submissionEvents.fromStatus,
      toStatus: submissionEvents.toStatus,
      actorRole: submissionEvents.actorRole,
      actorName: users.displayName,
      actorUserId: submissionEvents.actorUserId,
      note: submissionEvents.note,
      createdAt: submissionEvents.createdAt,
    })
    .from(submissionEvents)
    .leftJoin(users, eq(users.id, submissionEvents.actorUserId))
    .where(eq(submissionEvents.submissionId, id))
    .orderBy(asc(submissionEvents.createdAt));
  const siblings = await db
    .select({
      id: submissions.id,
      artist: submissions.proposedArtist,
      title: submissions.proposedTitle,
      position: submissions.targetPosition,
      status: submissions.status,
    })
    .from(submissions)
    .where(and(eq(submissions.djSetId, summary.set.id), ne(submissions.id, id)))
    .orderBy(asc(submissions.createdAt))
    .limit(50);
  return {
    ...summary,
    evidence,
    events: eventRows.map((e) => ({
      id: e.id,
      action: e.action,
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      // Submitters see "Moderator"; the moderator's account name stays private.
      actor:
        e.actorUserId && e.actorUserId === summary.submitter.id
          ? options.userId
            ? "You"
            : `Submitter (${summary.submitter.displayName})`
          : e.actorRole === "user"
            ? (e.actorName ?? (e.actorUserId ? "Member" : "Visitor"))
            : "Moderator",
      note: e.note,
      createdAt: e.createdAt,
    })),
    siblings: siblings.map((s) => ({
      id: s.id,
      status: s.status,
      label: `${s.position ? `#${s.position} ` : ""}${s.artist ?? ""} – ${s.title ?? ""}`,
    })),
  };
}

/** Open community suggestions per tracklist position, shown on the set page as unconfirmed. */
export async function openSuggestionsForSet(db: DbExecutor, setId: string) {
  const rows = await baseQuery(db)
    .where(and(eq(submissions.djSetId, setId), inArray(submissions.status, [...OPEN_STATUSES])))
    .orderBy(asc(submissions.createdAt))
    .limit(200);
  return rows.map(toSummary);
}

/* ---------- Moderation ---------- */

export async function moderateSubmission(
  db: DbExecutor,
  actor: Actor,
  input: unknown,
): Promise<{ ok: true } | Fail> {
  if (actor.role === "user") return { ok: false, message: "Only moderators can do this." };
  const parsed = moderationSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);
  const value = parsed.data;
  const [submission] = await db
    .select()
    .from(submissions)
    .where(eq(submissions.id, value.submissionId))
    .for("update");
  if (!submission) return { ok: false, message: "Submission not found." };
  if (!isOpen(submission.status)) {
    return { ok: false, message: "This submission is already closed." };
  }
  const toStatus = actionTargetStatus[value.action];

  if (value.action === "duplicate") {
    const [original] = await db
      .select({ id: submissions.id, djSetId: submissions.djSetId })
      .from(submissions)
      .where(eq(submissions.id, value.duplicateOfId ?? ""));
    if (!original || original.id === submission.id || original.djSetId !== submission.djSetId) {
      return {
        ok: false,
        field: "duplicateOfId",
        message: "Choose another submission for the same set.",
      };
    }
  }

  if (value.action === "accept") {
    const artist = value.artist || submission.proposedArtist || "";
    const title = value.title || submission.proposedTitle || "";
    if (!artist || !title)
      return { ok: false, message: "An accepted track needs an artist and a title." };
    const applied = await applyEntryChange(db, submission.djSetId, {
      kind: submission.kind,
      entryId: submission.tracklistEntryId,
      position: submission.targetPosition,
      snapshot: submission.targetSnapshot,
      startSeconds: submission.startSeconds,
      artist,
      title,
      version: (value.version ?? submission.proposedVersion) || null,
    });
    if (!applied.ok) return applied;
  }

  await db
    .update(submissions)
    .set({
      status: toStatus,
      duplicateOfId: value.action === "duplicate" ? value.duplicateOfId : null,
    })
    .where(eq(submissions.id, submission.id));
  await db.insert(submissionEvents).values({
    submissionId: submission.id,
    action: "status_changed",
    fromStatus: submission.status,
    toStatus,
    actorUserId: actor.userId,
    actorRole: actor.role,
    note: value.note || null,
  });
  return { ok: true };
}

/** ID Hunter: unidentified rows in published sets, newest sets first. */
export async function listOpenIds(db: DbExecutor, limit = 100) {
  return db
    .select({
      setSlug: djSets.slug,
      setTitle: djSets.displayTitle,
      position: tracklistEntries.position,
      startSeconds: tracklistEntries.startSeconds,
      suggestions:
        sql<number>`(SELECT COUNT(*) FROM submissions s WHERE s.dj_set_id = "dj_sets"."id"
        AND s.target_position = "tracklist_entries"."position" AND s.kind = 'identification'
        AND s.status IN ('submitted', 'under_review', 'needs_evidence'))`.mapWith(Number),
      youtubeUrl: sql<
        string | null
      >`(SELECT ss.url FROM set_sources ss WHERE ss.dj_set_id = "dj_sets"."id"
        AND ss.platform = 'youtube' LIMIT 1)`,
    })
    .from(tracklistEntries)
    .innerJoin(djSets, eq(djSets.id, tracklistEntries.djSetId))
    .where(
      and(eq(djSets.visibility, "published"), eq(tracklistEntries.identification, "unidentified")),
    )
    .orderBy(desc(djSets.publishedAt), asc(tracklistEntries.position))
    .limit(limit);
}

/* ---------- Public profiles ---------- */

export type PublicProfile = {
  displayName: string;
  memberSince: Date;
  accepted: number;
  contributions: {
    id: string;
    kind: SubmissionKind;
    setSlug: string;
    setTitle: string;
    artist: string;
    title: string;
    acceptedAt: Date;
  }[];
};

/**
 * A member's public page: only when they turned it on, and only public facts — display name,
 * member since, and suggestions accepted into published sets. Never email or open suggestions.
 */
export async function getPublicProfile(
  db: DbExecutor,
  slug: string,
): Promise<PublicProfile | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const [user] = await db
    .select({ id: users.id, displayName: users.displayName, createdAt: users.createdAt })
    .from(users)
    .where(
      and(eq(users.profileSlug, slug), eq(users.profilePublic, true), eq(users.status, "active")),
    );
  if (!user) return null;
  const rows = await db
    .select({
      id: submissions.id,
      kind: submissions.kind,
      setSlug: djSets.slug,
      setTitle: djSets.displayTitle,
      artist: submissions.proposedArtist,
      title: submissions.proposedTitle,
      acceptedAt: submissions.updatedAt,
    })
    .from(submissions)
    .innerJoin(djSets, eq(djSets.id, submissions.djSetId))
    .where(
      and(
        eq(submissions.userId, user.id),
        eq(submissions.status, "accepted"),
        eq(djSets.visibility, "published"),
      ),
    )
    .orderBy(desc(submissions.updatedAt))
    .limit(200);
  return {
    displayName: user.displayName,
    memberSince: user.createdAt,
    accepted: rows.length,
    contributions: rows.map((r) => ({ ...r, artist: r.artist ?? "", title: r.title ?? "" })),
  };
}

/** Counts for the member's own account page. */
export async function contributionStats(db: DbExecutor, userId: string) {
  const rows = await db
    .select({ status: submissions.status, n: count() })
    .from(submissions)
    .where(eq(submissions.userId, userId))
    .groupBy(submissions.status);
  const by = Object.fromEntries(rows.map((r) => [r.status, r.n])) as Partial<
    Record<SubmissionStatus, number>
  >;
  const total = rows.reduce((sum, r) => sum + r.n, 0);
  const open = (by.submitted ?? 0) + (by.under_review ?? 0) + (by.needs_evidence ?? 0);
  return {
    total,
    open,
    accepted: by.accepted ?? 0,
    rejected: by.rejected ?? 0,
    duplicate: by.duplicate ?? 0,
  };
}
