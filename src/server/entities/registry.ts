import { and, eq, isNull } from "drizzle-orm";
import { AppError } from "../../lib/errors";
import { normalizeName } from "../../lib/text/normalize";
import { aliases, entities, entityMerges, matchCandidates } from "../db/schema";
import type { DbExecutor, EntityKind } from "../db/types";
import type { ReviewSuggestion } from "./resolution";

/** Creates the registry row every domain record needs. Call inside the same transaction. */
export async function createEntity(db: DbExecutor, kind: EntityKind): Promise<string> {
  const [row] = await db.insert(entities).values({ kind }).returning({ id: entities.id });
  if (!row) throw new AppError("INTERNAL_ERROR", "Could not create the record.");
  return row.id;
}

/** Adds an alternative name. Re-adding the same (normalised) name is a no-op. */
export async function addAlias(
  db: DbExecutor,
  input: {
    entityId: string;
    name: string;
    type?: (typeof aliases.$inferInsert)["type"];
    source?: string;
  },
): Promise<void> {
  const nameNormalized = normalizeName(input.name);
  if (!nameNormalized) throw new AppError("VALIDATION_ERROR", "Alias cannot be empty.");
  await db
    .insert(aliases)
    .values({
      entityId: input.entityId,
      name: input.name.trim(),
      nameNormalized,
      type: input.type ?? "alternate_name",
      source: input.source,
    })
    .onConflictDoNothing({ target: [aliases.entityId, aliases.nameNormalized] });
}

/** Stores resolver suggestions for human review. Never merges or links anything by itself. */
export async function queueMatchCandidates(
  db: DbExecutor,
  input: { kind: EntityKind; subjectId: string; suggestions: readonly ReviewSuggestion[] },
): Promise<void> {
  const rows = input.suggestions
    .filter((s) => s.id !== input.subjectId)
    .map((s) => ({
      kind: input.kind,
      subjectId: input.subjectId,
      candidateId: s.id,
      score: s.score.toFixed(3),
      evidence: { reason: s.reason, matchedText: s.matchedText },
    }));
  if (rows.length === 0) return;
  await db
    .insert(matchCandidates)
    .values(rows)
    .onConflictDoNothing({ target: [matchCandidates.subjectId, matchCandidates.candidateId] });
}

/**
 * Merges `sourceId` into `targetId` after an explicit decision (with a written reason).
 * The source record is kept and points to the target; the decision is logged in entity_merges.
 * Must run inside a transaction together with moving relations (done per module).
 */
export async function mergeEntities(
  db: DbExecutor,
  input: {
    kind: EntityKind;
    sourceId: string;
    targetId: string;
    reason: string;
    matchCandidateId?: string;
  },
): Promise<void> {
  if (input.sourceId === input.targetId) {
    throw new AppError("VALIDATION_ERROR", "A record cannot be merged into itself.");
  }
  if (!input.reason.trim()) {
    throw new AppError("VALIDATION_ERROR", "A merge needs a reason.");
  }

  const [target] = await db
    .select({ id: entities.id, mergedIntoId: entities.mergedIntoId })
    .from(entities)
    .where(and(eq(entities.id, input.targetId), eq(entities.kind, input.kind)));
  if (!target) throw new AppError("NOT_FOUND", "The record to merge into does not exist.");
  if (target.mergedIntoId) {
    throw new AppError("CONFLICT", "The target was itself merged — merge into its final record.");
  }

  const updated = await db
    .update(entities)
    .set({ mergedIntoId: input.targetId })
    .where(
      and(
        eq(entities.id, input.sourceId),
        eq(entities.kind, input.kind),
        isNull(entities.mergedIntoId),
      ),
    )
    .returning({ id: entities.id });
  if (updated.length === 0) {
    throw new AppError("CONFLICT", "The record does not exist or was already merged.");
  }

  await db.insert(entityMerges).values({
    kind: input.kind,
    sourceId: input.sourceId,
    targetId: input.targetId,
    reason: input.reason.trim(),
    matchCandidateId: input.matchCandidateId,
  });

  if (input.matchCandidateId) {
    await db
      .update(matchCandidates)
      .set({ status: "accepted", reviewedAt: new Date() })
      .where(eq(matchCandidates.id, input.matchCandidateId));
  }
}
