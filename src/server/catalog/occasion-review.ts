import { and, eq, inArray } from "drizzle-orm";
import { normalizeName } from "@/lib/text/normalize";
import {
  closeOtherReviews,
  moveNamesToAliases,
  redirectSlugs,
} from "@/server/catalog/merge-helpers";
import {
  freeEditionSlug,
  liveEditionsOf,
  refreshEditionPublication,
  refreshEventPublication,
  refreshFestivalPublication,
  refreshVenuePublication,
} from "@/server/catalog/occasions";
import { djSets, events, festivalEditions, festivals, stages, venues } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { mergeEntities } from "@/server/entities/registry";
import { editionName } from "@/features/occasions/seo";

/**
 * Manual merges of festivals, events and venues from the review queue. Sets, stages and editions
 * move to the existing record; nothing is deleted except stages that became exact duplicates.
 */

export type OccasionKind = "festival" | "event" | "venue";

export async function occasionNamesOf(db: DbExecutor, kind: OccasionKind, ids: string[]) {
  const rows =
    kind === "festival"
      ? await db
          .select({ id: festivals.id, name: festivals.name, slug: festivals.slug })
          .from(festivals)
          .where(inArray(festivals.id, ids))
      : kind === "event"
        ? await db
            .select({
              id: events.id,
              name: events.name,
              slug: events.slug,
              startsOn: events.startsOn,
            })
            .from(events)
            .where(inArray(events.id, ids))
            .then((list) =>
              list.map((e) => ({ ...e, name: e.startsOn ? `${e.name} (${e.startsOn})` : e.name })),
            )
        : await db
            .select({ id: venues.id, name: venues.name, slug: venues.slug, city: venues.city })
            .from(venues)
            .where(inArray(venues.id, ids))
            .then((list) =>
              list.map((v) => ({ ...v, name: v.city ? `${v.name}, ${v.city}` : v.name })),
            );
  return new Map(rows.map((row) => [row.id, { name: row.name, slug: row.slug }]));
}

type StageParent = { festivalEditionId: string } | { eventId: string };

/** Moves stages to another parent; a stage that already exists there absorbs the sets. */
async function moveStages(db: DbExecutor, from: StageParent, to: StageParent) {
  const fromWhere =
    "festivalEditionId" in from
      ? eq(stages.festivalEditionId, from.festivalEditionId)
      : eq(stages.eventId, from.eventId);
  const toWhere =
    "festivalEditionId" in to
      ? eq(stages.festivalEditionId, to.festivalEditionId)
      : eq(stages.eventId, to.eventId);
  const sourceStages = await db.select().from(stages).where(fromWhere);
  const targetStages = await db.select().from(stages).where(toWhere);
  for (const stage of sourceStages) {
    const same = targetStages.find((t) => t.nameNormalized === stage.nameNormalized);
    if (same) {
      await db.update(djSets).set({ stageId: same.id }).where(eq(djSets.stageId, stage.id));
      await db.delete(stages).where(eq(stages.id, stage.id));
    } else {
      await db
        .update(stages)
        .set(
          "festivalEditionId" in to
            ? { festivalEditionId: to.festivalEditionId, eventId: null }
            : { eventId: to.eventId, festivalEditionId: null },
        )
        .where(eq(stages.id, stage.id));
    }
  }
}

export async function mergeFestival(
  db: DbExecutor,
  sourceId: string,
  targetId: string,
  candidateId: string,
) {
  const [source] = await db.select().from(festivals).where(eq(festivals.id, sourceId));
  const [target] = await db.select().from(festivals).where(eq(festivals.id, targetId));
  if (!source || !target) throw new Error("Festival not found");

  const touchedEditions = new Set<string>();
  const targetEditions = await db
    .select()
    .from(festivalEditions)
    .where(
      inArray(
        festivalEditions.id,
        (await liveEditionsOf(db, targetId)).map((e) => e.id),
      ),
    );
  for (const { id: editionId } of await liveEditionsOf(db, sourceId)) {
    const [edition] = await db
      .select()
      .from(festivalEditions)
      .where(eq(festivalEditions.id, editionId));
    if (!edition) continue;
    touchedEditions.add(edition.id);
    const twin = targetEditions.find(
      (t) =>
        t.year === edition.year &&
        normalizeName(t.label ?? "") === normalizeName(edition.label ?? ""),
    );
    if (twin) {
      // The same edition recorded twice: sets and stages move to the existing one.
      touchedEditions.add(twin.id);
      await db
        .update(djSets)
        .set({ festivalEditionId: twin.id })
        .where(eq(djSets.festivalEditionId, edition.id));
      await moveStages(db, { festivalEditionId: edition.id }, { festivalEditionId: twin.id });
      if (!twin.venueId && edition.venueId) {
        await db
          .update(festivalEditions)
          .set({ venueId: edition.venueId })
          .where(eq(festivalEditions.id, twin.id));
      }
      await mergeEntities(db, {
        kind: "festival_edition",
        sourceId: edition.id,
        targetId: twin.id,
        reason: `Same edition (${editionName(target.name, twin.year, twin.label)}), festival merged`,
      });
    } else {
      await db
        .update(festivalEditions)
        .set({ festivalId: targetId, slug: await freeEditionSlug(db, targetId, edition.slug) })
        .where(eq(festivalEditions.id, edition.id));
    }
  }

  await moveNamesToAliases(db, {
    sourceId,
    sourceName: source.name,
    targetId,
    targetNameNormalized: target.nameNormalized,
  });
  await redirectSlugs(db, "festival", sourceId, source.slug, targetId);
  await closeOtherReviews(db, sourceId, candidateId);
  await mergeEntities(db, {
    kind: "festival",
    sourceId,
    targetId,
    reason: "Same festival (editor review)",
    matchCandidateId: candidateId,
  });
  for (const id of touchedEditions) await refreshEditionPublication(db, id);
  await refreshFestivalPublication(db, sourceId);
  await refreshFestivalPublication(db, targetId);
}

export async function mergeEvent(
  db: DbExecutor,
  sourceId: string,
  targetId: string,
  candidateId: string,
) {
  const [source] = await db.select().from(events).where(eq(events.id, sourceId));
  const [target] = await db.select().from(events).where(eq(events.id, targetId));
  if (!source || !target) throw new Error("Event not found");

  await db.update(djSets).set({ eventId: targetId }).where(eq(djSets.eventId, sourceId));
  await moveStages(db, { eventId: sourceId }, { eventId: targetId });
  // Fill what the existing record doesn't know yet; never overwrite.
  if ((!target.venueId && source.venueId) || (!target.startsOn && source.startsOn)) {
    await db
      .update(events)
      .set({
        venueId: target.venueId ?? source.venueId,
        startsOn: target.startsOn ?? source.startsOn,
      })
      .where(eq(events.id, targetId));
  }
  await moveNamesToAliases(db, {
    sourceId,
    sourceName: source.name,
    targetId,
    targetNameNormalized: target.nameNormalized,
  });
  await redirectSlugs(db, "event", sourceId, source.slug, targetId);
  await closeOtherReviews(db, sourceId, candidateId);
  await mergeEntities(db, {
    kind: "event",
    sourceId,
    targetId,
    reason: "Same event (editor review)",
    matchCandidateId: candidateId,
  });
  await refreshEventPublication(db, sourceId);
  await refreshEventPublication(db, targetId);
}

export async function mergeVenue(
  db: DbExecutor,
  sourceId: string,
  targetId: string,
  candidateId: string,
) {
  const [source] = await db.select().from(venues).where(eq(venues.id, sourceId));
  const [target] = await db.select().from(venues).where(eq(venues.id, targetId));
  if (!source || !target) throw new Error("Venue not found");

  await db.update(djSets).set({ venueId: targetId }).where(eq(djSets.venueId, sourceId));
  await db.update(events).set({ venueId: targetId }).where(eq(events.venueId, sourceId));
  await db
    .update(festivalEditions)
    .set({ venueId: targetId })
    .where(eq(festivalEditions.venueId, sourceId));
  if ((!target.city && source.city) || (!target.countryCode && source.countryCode)) {
    await db
      .update(venues)
      .set({
        city: target.city ?? source.city,
        countryCode: target.countryCode ?? source.countryCode,
      })
      .where(and(eq(venues.id, targetId)));
  }
  await moveNamesToAliases(db, {
    sourceId,
    sourceName: source.name,
    targetId,
    targetNameNormalized: target.nameNormalized,
  });
  await redirectSlugs(db, "venue", sourceId, source.slug, targetId);
  await closeOtherReviews(db, sourceId, candidateId);
  await mergeEntities(db, {
    kind: "venue",
    sourceId,
    targetId,
    reason: "Same venue (editor review)",
    matchCandidateId: candidateId,
  });
  await refreshVenuePublication(db, sourceId);
  await refreshVenuePublication(db, targetId);
}
