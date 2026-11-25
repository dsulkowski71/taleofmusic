import { and, eq, ne, or } from "drizzle-orm";
import { normalizeName } from "@/lib/text/normalize";
import { aliases, matchCandidates, slugRedirects } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { addAlias } from "@/server/entities/registry";

/** Shared steps of a manual merge (review queue). Always called inside one transaction. */

/** Other open review items about the merged record no longer make sense: close them. */
export async function closeOtherReviews(db: DbExecutor, sourceId: string, keepId: string) {
  await db
    .update(matchCandidates)
    .set({ status: "rejected", reviewedAt: new Date(), reviewNote: "Closed: record was merged" })
    .where(
      and(
        eq(matchCandidates.status, "pending"),
        ne(matchCandidates.id, keepId),
        or(eq(matchCandidates.subjectId, sourceId), eq(matchCandidates.candidateId, sourceId)),
      ),
    );
}

/** Old addresses of the merged record (and its earlier redirects) point to the target. */
export async function redirectSlugs(
  db: DbExecutor,
  kind: "artist" | "track" | "festival" | "event" | "venue",
  sourceId: string,
  sourceSlug: string,
  targetId: string,
) {
  await db
    .update(slugRedirects)
    .set({ entityId: targetId })
    .where(and(eq(slugRedirects.kind, kind), eq(slugRedirects.entityId, sourceId)));
  await db
    .insert(slugRedirects)
    .values({ kind, oldSlug: sourceSlug, entityId: targetId })
    .onConflictDoUpdate({
      target: [slugRedirects.kind, slugRedirects.oldSlug],
      set: { entityId: targetId },
    });
}

/** The merged record's name and aliases become aliases of the target. */
export async function moveNamesToAliases(
  db: DbExecutor,
  input: { sourceId: string; sourceName: string; targetId: string; targetNameNormalized: string },
) {
  const sourceAliases = await db
    .select({ name: aliases.name })
    .from(aliases)
    .where(eq(aliases.entityId, input.sourceId));
  await db.delete(aliases).where(eq(aliases.entityId, input.sourceId));
  for (const alias of [{ name: input.sourceName }, ...sourceAliases]) {
    if (normalizeName(alias.name) !== input.targetNameNormalized) {
      await addAlias(db, {
        entityId: input.targetId,
        name: alias.name,
        type: "alternate_name",
        source: "merge",
      });
    }
  }
}
