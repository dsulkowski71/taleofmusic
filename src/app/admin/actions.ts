"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { isDatabaseConfigured, serverEnv } from "@/config/env.server";
import { saveSetSchema, type SaveSetInput } from "@/features/set-editor/schema";
import { isAppError, toAppError } from "@/lib/errors";
import { ENTITY_KINDS, entityConfig, type EntityKind } from "@/features/admin/entity-config";
import { recordAudit } from "@/server/admin/audit";
import { addEntityAlias, removeEntityAlias, updateEntity } from "@/server/catalog/editing";
import { resetCatalogue } from "@/server/maintenance/reset-catalogue";
import { requireAdmin } from "@/server/admin/require-admin";
import { addArtistAlias } from "@/server/catalog/artists";
import { acceptReview, rejectReview } from "@/server/catalog/review";
import { getDb } from "@/server/db/client";
import { contentReports, djSets, matchCandidates, sessions, users } from "@/server/db/schema";
import {
  autofillPreview,
  splitPastedInput,
  type AutofilledPreview,
} from "@/server/import/autofill";
import { importFromUrl, type ImportOutcome } from "@/server/import/import-service";
import { purgeExpiredYoutubeData } from "@/server/maintenance/platform-data";
import { purgeExpiredMoments, refreshCommentInsights } from "@/server/community/comment-insights";
import { decideMediaLink } from "@/server/community/media-links";
import { applyMigrations, migrationStatus } from "@/server/maintenance/migrations";
import { rebuildTrackFamilies } from "@/server/catalog/tracks";
import { closeReport } from "@/server/community/reports";
import { changeSetSlug } from "@/server/sets/public-sets";
import { publishSet, saveSet, unpublishSet, type SaveResult } from "@/server/sets/set-service";

/** Messages shown to the editor never include technical details. */
function failure(error: unknown): { ok: false; message: string } {
  const appError = toAppError(error);
  if (!isAppError(error)) console.error("[admin action]", error);
  return { ok: false, message: appError.message };
}

/**
 * Accepts a link, or pasted text that contains the link (title, description, tracklist…).
 * Returns the import preview with every detail that could be read pre-filled for checking.
 */
export async function previewImportAction(
  pasted: string,
): Promise<{ ok: true; preview: AutofilledPreview } | { ok: false; message: string }> {
  try {
    await requireAdmin();
    const input = z.string().max(50_000).parse(pasted);
    const { url, text } = splitPastedInput(input);
    if (!url) {
      return {
        ok: false,
        message:
          "Add the link to the set (YouTube, SoundCloud or Mixcloud) — the rest is filled in from it.",
      };
    }
    const outcome: ImportOutcome = await importFromUrl(url, {
      fetchEnabled: serverEnv.SET_IMPORT_FETCH_ENABLED,
      youtubeApiKey: serverEnv.YOUTUBE_API_KEY,
    });
    if (!outcome.ok) return outcome;
    const db = isDatabaseConfigured() ? getDb() : null;
    // Housekeeping on the way: drop YouTube texts older than the API policy allows.
    if (db) {
      await purgeExpiredYoutubeData(db).catch((error: unknown) => console.error(error));
      await purgeExpiredMoments(db).catch((error: unknown) => console.error(error));
    }
    return { ok: true, preview: await autofillPreview(db, outcome.preview, text) };
  } catch (error) {
    return failure(error);
  }
}

async function setTitle(id: string): Promise<string> {
  const [row] = await getDb()
    .select({ title: djSets.displayTitle })
    .from(djSets)
    .where(eq(djSets.id, id));
  return row?.title ?? id;
}

export async function saveSetAction(input: SaveSetInput): Promise<SaveResult> {
  try {
    const actor = await requireAdmin();
    const parsed = saveSetSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: "Some fields need attention. Check the highlighted fields." };
    }
    const result = await saveSet(getDb(), parsed.data);
    if (result.ok) {
      await recordAudit(getDb(), actor, {
        action: parsed.data.setId ? "set.update" : "set.create",
        entityKind: "set",
        entityId: result.setId,
        summary: `${parsed.data.setId ? "Saved" : "Created"} set “${parsed.data.form.displayTitle}” (${parsed.data.form.entries.length} rows)`,
        after: {
          displayTitle: parsed.data.form.displayTitle,
          performers: parsed.data.form.performers,
          performedOn: parsed.data.form.performedOn,
          occasion: parsed.data.form.occasion ?? null,
          rows: parsed.data.form.entries.length,
          verifiedRows: parsed.data.form.entries.filter((e) => e.verified).length,
        },
      });
      revalidatePath("/admin/sets");
      // Read the comments once the set is public (moments and answers to its IDs).
      after(() => readComments(result.setId));
    }
    return result;
  } catch (error) {
    return failure(error);
  }
}

/** Comment moments and answers for a published set; failures only get logged. */
async function readComments(setId: string) {
  try {
    await refreshCommentInsights(getDb(), setId, { youtubeApiKey: serverEnv.YOUTUBE_API_KEY });
  } catch (error) {
    console.error("[comments] could not read comments", error);
  }
}

const setIdSchema = z.uuid();

export async function publishSetAction(setId: string): Promise<{ ok: boolean; message?: string }> {
  try {
    const actor = await requireAdmin();
    const id = setIdSchema.parse(setId);
    const result = await publishSet(getDb(), id);
    if (result.ok) {
      await recordAudit(getDb(), actor, {
        action: "set.publish",
        entityKind: "set",
        entityId: id,
        summary: `Published set “${await setTitle(id)}”`,
      });
      after(() => readComments(id));
    }
    revalidatePath("/admin/sets");
    return result;
  } catch (error) {
    return failure(error);
  }
}

export async function unpublishSetAction(
  setId: string,
): Promise<{ ok: boolean; message?: string }> {
  try {
    const actor = await requireAdmin();
    const id = setIdSchema.parse(setId);
    await unpublishSet(getDb(), id);
    await recordAudit(getDb(), actor, {
      action: "set.unpublish",
      entityKind: "set",
      entityId: id,
      summary: `Moved set “${await setTitle(id)}” back to draft`,
    });
    revalidatePath("/admin/sets");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

/** Takes a set off the site for good (kept for history; its address answers "gone"). */
export async function removeSetAction(
  setId: string,
  confirmTitle: string,
): Promise<{ ok: boolean; message?: string }> {
  try {
    const actor = await requireAdmin();
    const id = setIdSchema.parse(setId);
    const title = await setTitle(id);
    if (confirmTitle.trim() !== title.trim()) {
      return { ok: false, message: "Type the set's public name exactly to confirm." };
    }
    await getDb().transaction(async (tx) => {
      await unpublishSet(tx, id);
      await tx
        .update(djSets)
        .set({ visibility: "removed", indexable: false })
        .where(eq(djSets.id, id));
      await recordAudit(tx, actor, {
        action: "set.remove",
        entityKind: "set",
        entityId: id,
        summary: `Removed set “${title}” from the site`,
      });
    });
    revalidatePath("/admin/sets");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

export async function changeSlugAction(
  setId: string,
  slug: string,
): Promise<{ ok: true; slug: string } | { ok: false; message: string }> {
  try {
    const actor = await requireAdmin();
    const id = setIdSchema.parse(setId);
    const input = z.string().max(200).parse(slug);
    const db = getDb();
    const result = await db.transaction(async (tx) => {
      const [before] = await tx.select({ slug: djSets.slug }).from(djSets).where(eq(djSets.id, id));
      const changed = await changeSetSlug(tx, id, input);
      if (changed.ok) {
        await recordAudit(tx, actor, {
          action: "set.slug",
          entityKind: "set",
          entityId: id,
          summary: `Changed set address /sets/${before?.slug} → /sets/${changed.slug}`,
          before: { slug: before?.slug },
          after: { slug: changed.slug },
        });
      }
      return changed;
    });
    if (result.ok) revalidatePath("/admin/sets");
    return result;
  } catch (error) {
    return failure(error);
  }
}

type ActionResult = { ok: boolean; message?: string };
const uuid = z.uuid();

async function reviewSummary(tx: Parameters<typeof recordAudit>[0], candidateId: string) {
  const [item] = await tx.select().from(matchCandidates).where(eq(matchCandidates.id, candidateId));
  return item;
}

/** "Same record" in the review queue: merges the newer record into the existing one. */
export async function acceptReviewAction(candidateId: string): Promise<ActionResult> {
  try {
    const actor = await requireAdmin();
    const id = uuid.parse(candidateId);
    const result = await getDb().transaction(async (tx) => {
      const item = await reviewSummary(tx, id);
      const merged = await acceptReview(tx, id);
      if (merged.ok && item) {
        await recordAudit(tx, actor, {
          action: "review.merge",
          entityKind: item.kind,
          entityId: item.candidateId,
          summary: `Merged duplicate ${item.kind} ${item.subjectId} into ${item.candidateId}`,
          before: { duplicate: item.subjectId, kept: item.candidateId, score: item.score },
        });
      }
      return merged;
    });
    revalidatePath("/admin/review");
    return result;
  } catch (error) {
    return failure(error);
  }
}

/** "Different records" in the review queue: nothing is merged. */
export async function rejectReviewAction(candidateId: string): Promise<ActionResult> {
  try {
    const actor = await requireAdmin();
    const id = uuid.parse(candidateId);
    await getDb().transaction(async (tx) => {
      const item = await reviewSummary(tx, id);
      await rejectReview(tx, id);
      if (item) {
        await recordAudit(tx, actor, {
          action: "review.keep_separate",
          entityKind: item.kind,
          entityId: item.subjectId,
          summary: `Kept ${item.kind} ${item.subjectId} separate from ${item.candidateId}`,
        });
      }
    });
    revalidatePath("/admin/review");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

/** Roles and blocking of community accounts (admins only). */
export async function setUserAccessAction(
  userId: string,
  change: { role?: "user" | "moderator" | "admin"; status?: "active" | "banned" },
): Promise<{ ok: boolean; message?: string }> {
  try {
    const actor = await requireAdmin();
    const id = z.uuid().parse(userId);
    const parsed = z
      .object({
        role: z.enum(["user", "moderator", "admin"]).optional(),
        status: z.enum(["active", "banned"]).optional(),
      })
      .parse(change);
    if (actor.userId === id) {
      return { ok: false, message: "You can't change your own role or block yourself." };
    }
    await getDb().transaction(async (tx) => {
      const [before] = await tx
        .select({ name: users.displayName, role: users.role, status: users.status })
        .from(users)
        .where(eq(users.id, id));
      await tx.update(users).set(parsed).where(eq(users.id, id));
      // Blocking signs the person out everywhere.
      if (parsed.status === "banned") await tx.delete(sessions).where(eq(sessions.userId, id));
      await recordAudit(tx, actor, {
        action: parsed.status ? "member.status" : "member.role",
        entityKind: "member",
        entityId: id,
        summary: parsed.status
          ? `${parsed.status === "banned" ? "Blocked" : "Unblocked"} member ${before?.name ?? id}`
          : `Changed role of ${before?.name ?? id}: ${before?.role} → ${parsed.role}`,
        before: { role: before?.role, status: before?.status },
        after: parsed,
      });
    });
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

export async function closeReportAction(
  reportId: string,
  status: "resolved" | "dismissed",
  note: string,
): Promise<{ ok: boolean; message?: string }> {
  try {
    const actor = await requireAdmin();
    const id = z.uuid().parse(reportId);
    const decision = z.enum(["resolved", "dismissed"]).parse(status);
    const text = z.string().max(1000).parse(note);
    await getDb().transaction(async (tx) => {
      const [report] = await tx.select().from(contentReports).where(eq(contentReports.id, id));
      await closeReport(tx, id, decision, text);
      await recordAudit(tx, actor, {
        action: `report.${decision}`,
        entityKind: "report",
        entityId: id,
        summary: `${decision === "resolved" ? "Resolved" : "Dismissed"} report about ${report?.pagePath ?? "?"}${text ? `: ${text}` : ""}`,
      });
    });
    revalidatePath("/admin/reports");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

/* ---------- Database schema ---------- */

/** Applies pending migrations shipped with this build (admin only, audited). */
export async function applyMigrationsAction(): Promise<{ ok: boolean; message?: string }> {
  try {
    const actor = await requireAdmin();
    const db = getDb();
    const before = await migrationStatus(db);
    const after = await applyMigrations(db);
    await recordAudit(db, actor, {
      action: "system.migrate",
      entityKind: "system",
      entityId: null,
      summary: `Applied database migrations: ${before.pending.join(", ") || "none"}`,
    });
    revalidatePath("/admin/system");
    return {
      ok: after.pending.length === 0,
      message:
        after.pending.length === 0
          ? `Applied ${before.pending.length}. The schema is up to date.`
          : `Still waiting: ${after.pending.join(", ")}.`,
    };
  } catch (error) {
    return failure(error);
  }
}

/** Gives remixes their originals and refreshes which track pages are public. */
export async function rebuildTrackFamiliesAction(): Promise<{ ok: boolean; message?: string }> {
  try {
    const actor = await requireAdmin();
    const db = getDb();
    const result = await db.transaction((tx) => rebuildTrackFamilies(tx));
    await recordAudit(db, actor, {
      action: "system.rebuild_tracks",
      entityKind: "system",
      entityId: null,
      summary: `Rebuilt tracks: ${result.rowsLinked} rows linked, ${result.versions} versions checked, ${result.originalsCreated} originals added`,
    });
    revalidatePath("/tracks");
    return {
      ok: true,
      message: `Gave ${result.rowsLinked} tracklist row${result.rowsLinked === 1 ? "" : "s"} their track page, checked ${result.versions} versions, added ${result.originalsCreated} original${result.originalsCreated === 1 ? "" : "s"}.`,
    };
  } catch (error) {
    return failure(error);
  }
}

/** Empties the database for a fresh start (keeps the watched channels). Needs "DELETE" typed. */
export async function resetCatalogueAction(
  confirmation: string,
): Promise<{ ok: boolean; message?: string }> {
  try {
    const actor = await requireAdmin();
    if (confirmation.trim() !== "DELETE") {
      return { ok: false, message: "Type DELETE to confirm." };
    }
    const db = getDb();
    const result = await resetCatalogue(db);
    // Accounts are gone too: the entry keeps the name, not a link to a user.
    await recordAudit(
      db,
      { ...actor, userId: null },
      {
        action: "system.reset_catalogue",
        entityKind: "system",
        entityId: null,
        summary: `Cleared the database (${result.tables} tables); watched channels kept`,
      },
    );
    revalidatePath("/", "layout");
    return {
      ok: true,
      message: `Cleared ${result.tables} tables. The watched channels are kept and will be checked on the next run.`,
    };
  } catch (error) {
    return failure(error);
  }
}

/* ---------- Media links (where a track can be heard or bought) ---------- */

export async function decideMediaLinkAction(
  linkId: string,
  decision: "accepted" | "rejected",
): Promise<{ ok: boolean; message?: string }> {
  try {
    const actor = await requireAdmin();
    const id = z.uuid().parse(linkId);
    const status = z.enum(["accepted", "rejected"]).parse(decision);
    const result = await getDb().transaction(async (tx) => {
      const decided = await decideMediaLink(tx, id, status);
      if (!decided.ok) return decided;
      await recordAudit(tx, actor, {
        action: `media_link.${status === "accepted" ? "accept" : "reject"}`,
        entityKind: "track",
        entityId: decided.trackId,
        summary: `${status === "accepted" ? "Accepted" : "Rejected"} media link ${decided.url}`,
      });
      return decided;
    });
    if (!result.ok) return result;
    revalidatePath("/admin/media-links");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

/* ---------- Catalogue records (artists, tracks, festivals, editions, events, venues) ---------- */

const entityKindSchema = z.enum(ENTITY_KINDS);

export async function updateEntityAction(
  kind: EntityKind,
  id: string,
  values: Record<string, string>,
): Promise<{ ok: boolean; message?: string; field?: string }> {
  try {
    const actor = await requireAdmin();
    const parsedKind = entityKindSchema.parse(kind);
    const entityId = uuid.parse(id);
    const input = z.record(z.string(), z.string().max(400)).parse(values);
    const result = await getDb().transaction(async (tx) => {
      const updated = await updateEntity(tx, parsedKind, entityId, input);
      if (updated.ok && updated.changes.length > 0) {
        await recordAudit(tx, actor, {
          action: `${parsedKind}.update`,
          entityKind: parsedKind,
          entityId,
          summary: `Edited ${entityConfig[parsedKind].label.toLowerCase()} “${updated.title}”: ${updated.changes
            .map((c) => `${c.label} “${c.from || "—"}” → “${c.to || "—"}”`)
            .join("; ")}`,
          before: Object.fromEntries(updated.changes.map((c) => [c.field, c.from])),
          after: Object.fromEntries(updated.changes.map((c) => [c.field, c.to])),
        });
      }
      return updated;
    });
    if (!result.ok) return result;
    revalidatePath(`/admin`, "layout");
    return {
      ok: true,
      message: result.changes.length > 0 ? "Changes saved." : "Nothing to change.",
    };
  } catch (error) {
    return failure(error);
  }
}

export async function addEntityAliasAction(
  kind: Exclude<EntityKind, "edition">,
  id: string,
  name: string,
): Promise<ActionResult> {
  try {
    const actor = await requireAdmin();
    const parsedKind = z.enum(["artist", "track", "festival", "event", "venue"]).parse(kind);
    const entityId = uuid.parse(id);
    const alias = z.string().max(200).parse(name);
    const result = await getDb().transaction(async (tx) => {
      const added =
        parsedKind === "artist"
          ? await addArtistAlias(tx, entityId, alias)
          : await addEntityAlias(tx, parsedKind, entityId, alias);
      if (added.ok) {
        await recordAudit(tx, actor, {
          action: "alias.add",
          entityKind: parsedKind,
          entityId,
          summary: `Added alias “${alias.trim()}”`,
          after: { alias: alias.trim() },
        });
      }
      return added;
    });
    revalidatePath(`/admin`, "layout");
    return result;
  } catch (error) {
    return failure(error);
  }
}

export async function removeEntityAliasAction(
  kind: Exclude<EntityKind, "edition">,
  id: string,
  aliasId: string,
): Promise<ActionResult> {
  try {
    const actor = await requireAdmin();
    const parsedKind = z.enum(["artist", "track", "festival", "event", "venue"]).parse(kind);
    const entityId = uuid.parse(id);
    const aliasKey = uuid.parse(aliasId);
    await getDb().transaction(async (tx) => {
      const name = await removeEntityAlias(tx, entityId, aliasKey);
      if (name) {
        await recordAudit(tx, actor, {
          action: "alias.remove",
          entityKind: parsedKind,
          entityId,
          summary: `Removed alias “${name}”`,
          before: { alias: name },
        });
      }
    });
    revalidatePath(`/admin`, "layout");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}
