import { and, asc, eq, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import type { OccasionValues, SetFormValues } from "@/features/set-editor/schema";
import { editionSlugBase, evaluateOccasionPage } from "@/features/occasions/seo";
import { normalizeName } from "@/lib/text/normalize";
import { slugify } from "@/lib/validation/common";
import { uniqueSlug } from "@/server/catalog/slugs";
import {
  aliases,
  djSets,
  entities,
  events,
  festivalEditions,
  festivals,
  stages,
  venues,
} from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { createEntity, queueMatchCandidates } from "@/server/entities/registry";
import {
  resolveEntity,
  type ResolutionCandidate,
  type ReviewSuggestion,
} from "@/server/entities/resolution";

/**
 * Festivals, festival editions, events, stages and venues as typed by an editor for a set.
 * Records are created on the fly, but only from what was typed: no dates, places or stages are
 * inferred. Uncertain matches create a separate record and a review item — nothing is merged.
 */

export type OccasionStats = { createdOccasions: number; occasionsToReview: number };

/** The records a set points to — used to refresh pages after an edit. */
export type OccasionLinks = {
  festivalIds: Set<string>;
  editionIds: Set<string>;
  eventIds: Set<string>;
  venueIds: Set<string>;
};

/* ---------- Candidates ---------- */

async function aliasesFor(db: DbExecutor, ids: string[]) {
  if (ids.length === 0) return [];
  return db
    .select({ entityId: aliases.entityId, name: aliases.name })
    .from(aliases)
    .where(inArray(aliases.entityId, ids));
}

function withAliases<T extends { id: string; name: string }>(
  rows: T[],
  aliasRows: { entityId: string; name: string }[],
): (T & ResolutionCandidate)[] {
  return rows.map((row) => ({
    ...row,
    aliases: aliasRows.filter((a) => a.entityId === row.id).map((a) => a.name),
  }));
}

function aliasMatches(db: DbExecutor, normalized: string) {
  return db
    .select({ id: aliases.entityId })
    .from(aliases)
    .where(eq(aliases.nameNormalized, normalized));
}

function firstWordPattern(normalized: string) {
  return `${normalized.split(" ")[0] ?? normalized}%`;
}

async function festivalCandidates(db: DbExecutor, name: string) {
  const normalized = normalizeName(name);
  const rows = await db
    .select({ id: festivals.id, name: festivals.name })
    .from(festivals)
    .innerJoin(entities, eq(entities.id, festivals.id))
    .where(
      and(
        isNull(entities.mergedIntoId),
        or(
          eq(festivals.nameNormalized, normalized),
          sql`${festivals.nameNormalized} LIKE ${firstWordPattern(normalized)}`,
          inArray(festivals.id, aliasMatches(db, normalized)),
        ),
      ),
    )
    .limit(50);
  return withAliases(
    rows,
    await aliasesFor(
      db,
      rows.map((r) => r.id),
    ),
  );
}

async function eventCandidates(db: DbExecutor, name: string) {
  const normalized = normalizeName(name);
  const rows = await db
    .select({ id: events.id, name: events.name, startsOn: events.startsOn })
    .from(events)
    .innerJoin(entities, eq(entities.id, events.id))
    .where(
      and(
        isNull(entities.mergedIntoId),
        or(
          eq(events.nameNormalized, normalized),
          sql`${events.nameNormalized} LIKE ${firstWordPattern(normalized)}`,
          inArray(events.id, aliasMatches(db, normalized)),
        ),
      ),
    )
    .limit(100);
  return withAliases(
    rows,
    await aliasesFor(
      db,
      rows.map((r) => r.id),
    ),
  );
}

async function venueCandidates(db: DbExecutor, name: string) {
  const normalized = normalizeName(name);
  const rows = await db
    .select({
      id: venues.id,
      name: venues.name,
      city: venues.city,
      countryCode: venues.countryCode,
    })
    .from(venues)
    .innerJoin(entities, eq(entities.id, venues.id))
    .where(
      and(
        isNull(entities.mergedIntoId),
        or(
          eq(venues.nameNormalized, normalized),
          sql`${venues.nameNormalized} LIKE ${firstWordPattern(normalized)}`,
          inArray(venues.id, aliasMatches(db, normalized)),
        ),
      ),
    )
    .limit(50);
  return withAliases(
    rows,
    await aliasesFor(
      db,
      rows.map((r) => r.id),
    ),
  );
}

type Resolved = { id: string; created: boolean; needsReview: boolean };

/* ---------- Resolution ---------- */

export async function resolveFestival(db: DbExecutor, name: string): Promise<Resolved> {
  const trimmed = name.trim();
  const result = resolveEntity(trimmed, await festivalCandidates(db, trimmed));
  if (result.decision === "link")
    return { id: result.entityId, created: false, needsReview: false };
  const id = await createEntity(db, "festival");
  await db.insert(festivals).values({
    id,
    name: trimmed.slice(0, 200),
    nameNormalized: normalizeName(trimmed).slice(0, 200),
    slug: await uniqueSlug(db, "festival", slugify(trimmed)),
  });
  if (result.decision === "review") {
    await queueMatchCandidates(db, {
      kind: "festival",
      subjectId: id,
      suggestions: result.suggestions,
    });
  }
  return { id, created: true, needsReview: result.decision === "review" };
}

export async function freeEditionSlug(db: DbExecutor, festivalId: string, base: string) {
  const rows = await db
    .select({ slug: festivalEditions.slug })
    .from(festivalEditions)
    .where(eq(festivalEditions.festivalId, festivalId));
  const taken = new Set(rows.map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n += 1) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
  return `${base}-${Date.now()}`;
}

/** An edition is identified by festival + year + label (exact). Dates stay empty unless typed. */
export async function resolveEdition(
  db: DbExecutor,
  festivalId: string,
  year: number,
  label: string | null,
): Promise<Resolved> {
  const cleanLabel = label?.trim() || null;
  const rows = await db
    .select({ id: festivalEditions.id, label: festivalEditions.label })
    .from(festivalEditions)
    .innerJoin(entities, eq(entities.id, festivalEditions.id))
    .where(
      and(
        eq(festivalEditions.festivalId, festivalId),
        eq(festivalEditions.year, year),
        isNull(entities.mergedIntoId),
      ),
    );
  const match = rows.find(
    (row) => normalizeName(row.label ?? "") === normalizeName(cleanLabel ?? ""),
  );
  if (match) return { id: match.id, created: false, needsReview: false };
  const id = await createEntity(db, "festival_edition");
  await db.insert(festivalEditions).values({
    id,
    festivalId,
    year,
    label: cleanLabel,
    slug: await freeEditionSlug(db, festivalId, editionSlugBase(year, cleanLabel, slugify)),
  });
  return { id, created: true, needsReview: false };
}

/**
 * Events are identified by name AND date: the same club night on another date is another event.
 * A name match where one side has no date is uncertain → a new event plus a review item.
 */
export async function resolveEvent(
  db: DbExecutor,
  name: string,
  performedOn: string | null,
): Promise<Resolved> {
  const trimmed = name.trim();
  const candidates = (await eventCandidates(db, trimmed)).filter(
    // A different known date means a different occurrence — not a duplicate.
    (c) => !performedOn || !c.startsOn || c.startsOn === performedOn,
  );
  const result = resolveEntity(trimmed, candidates);
  let suggestions: ReviewSuggestion[] = result.decision === "review" ? result.suggestions : [];
  if (result.decision === "link") {
    const linked = candidates.find((c) => c.id === result.entityId);
    if ((linked?.startsOn ?? null) === performedOn) {
      return { id: result.entityId, created: false, needsReview: false };
    }
    suggestions = [
      { id: result.entityId, score: 1, reason: "exact_name", matchedText: linked?.name ?? trimmed },
    ];
  }
  const id = await createEntity(db, "event");
  await db.insert(events).values({
    id,
    name: trimmed.slice(0, 200),
    nameNormalized: normalizeName(trimmed).slice(0, 200),
    // The confirmed date of the set the event was created from.
    startsOn: performedOn,
    slug: await uniqueSlug(db, "event", slugify([trimmed, performedOn].filter(Boolean).join(" "))),
  });
  if (suggestions.length > 0) {
    await queueMatchCandidates(db, { kind: "event", subjectId: id, suggestions });
  }
  return { id, created: true, needsReview: suggestions.length > 0 };
}

/**
 * Venues are identified by name within a city. A venue with the same name in another known city
 * is a different place. Missing city/country of an existing venue is filled in, never overwritten.
 */
export async function resolveVenue(
  db: DbExecutor,
  input: { name: string; city: string | null; countryCode: string | null },
): Promise<Resolved> {
  const trimmed = input.name.trim();
  const city = input.city?.trim() || null;
  const country = input.countryCode?.trim().toUpperCase() || null;
  const candidates = (await venueCandidates(db, trimmed)).filter(
    (c) =>
      (!city || !c.city || normalizeName(c.city) === normalizeName(city)) &&
      (!country || !c.countryCode || c.countryCode === country),
  );
  const result = resolveEntity(trimmed, candidates);
  if (result.decision === "link") {
    const linked = candidates.find((c) => c.id === result.entityId);
    if (linked && ((!linked.city && city) || (!linked.countryCode && country))) {
      await db
        .update(venues)
        .set({ city: linked.city ?? city, countryCode: linked.countryCode ?? country })
        .where(eq(venues.id, linked.id));
    }
    return { id: result.entityId, created: false, needsReview: false };
  }
  const id = await createEntity(db, "venue");
  await db.insert(venues).values({
    id,
    name: trimmed.slice(0, 200),
    nameNormalized: normalizeName(trimmed).slice(0, 200),
    city,
    countryCode: country,
    slug: await uniqueSlug(db, "venue", slugify([trimmed, city].filter(Boolean).join(" "))),
  });
  if (result.decision === "review") {
    await queueMatchCandidates(db, {
      kind: "venue",
      subjectId: id,
      suggestions: result.suggestions,
    });
  }
  return { id, created: true, needsReview: result.decision === "review" };
}

async function resolveStage(
  db: DbExecutor,
  parent: { festivalEditionId: string } | { eventId: string },
  name: string,
): Promise<string> {
  const trimmed = name.trim();
  const normalized = normalizeName(trimmed);
  const parentWhere =
    "festivalEditionId" in parent
      ? eq(stages.festivalEditionId, parent.festivalEditionId)
      : eq(stages.eventId, parent.eventId);
  const [existing] = await db
    .select({ id: stages.id })
    .from(stages)
    .where(and(parentWhere, eq(stages.nameNormalized, normalized)));
  if (existing) return existing.id;
  const [created] = await db
    .insert(stages)
    .values({
      ...("festivalEditionId" in parent
        ? { festivalEditionId: parent.festivalEditionId }
        : { eventId: parent.eventId }),
      name: trimmed.slice(0, 160),
      nameNormalized: normalized.slice(0, 160),
    })
    .returning({ id: stages.id });
  if (!created) throw new Error("Could not create the stage.");
  return created.id;
}

/* ---------- Linking a set ---------- */

export async function occasionLinksOf(db: DbExecutor, setId: string): Promise<OccasionLinks> {
  const [row] = await db
    .select({
      editionId: djSets.festivalEditionId,
      eventId: djSets.eventId,
      festivalId: festivalEditions.festivalId,
      venueId: djSets.venueId,
    })
    .from(djSets)
    .leftJoin(festivalEditions, eq(festivalEditions.id, djSets.festivalEditionId))
    .where(eq(djSets.id, setId));
  const links: OccasionLinks = {
    festivalIds: new Set(),
    editionIds: new Set(),
    eventIds: new Set(),
    venueIds: new Set(),
  };
  if (row?.venueId) links.venueIds.add(row.venueId);
  if (row?.editionId) links.editionIds.add(row.editionId);
  if (row?.festivalId) links.festivalIds.add(row.festivalId);
  if (row?.eventId) links.eventIds.add(row.eventId);
  return links;
}

/** Links the set to what the editor typed (or unlinks it). Returns counts for the save message. */
export async function applyOccasion(
  db: DbExecutor,
  setId: string,
  form: Pick<SetFormValues, "performedOn"> & { occasion?: OccasionValues },
): Promise<OccasionStats> {
  const stats: OccasionStats = { createdOccasions: 0, occasionsToReview: 0 };
  const occasion = form.occasion;
  const count = (resolved: Resolved) => {
    if (resolved.created) stats.createdOccasions += 1;
    if (resolved.needsReview) stats.occasionsToReview += 1;
    return resolved.id;
  };

  const venueId = occasion?.venue
    ? count(
        await resolveVenue(db, {
          name: occasion.venue,
          city: occasion.city || null,
          countryCode: occasion.country || null,
        }),
      )
    : null;

  let festivalEditionId: string | null = null;
  let eventId: string | null = null;
  let stageId: string | null = null;

  if (occasion?.kind === "festival") {
    const festivalId = count(await resolveFestival(db, occasion.festival));
    festivalEditionId = count(
      await resolveEdition(
        db,
        festivalId,
        Number(occasion.editionYear),
        occasion.editionLabel || null,
      ),
    );
    if (occasion.stage) stageId = await resolveStage(db, { festivalEditionId }, occasion.stage);
    if (venueId) {
      await db
        .update(festivalEditions)
        .set({ venueId })
        .where(and(eq(festivalEditions.id, festivalEditionId), isNull(festivalEditions.venueId)));
    }
  } else if (occasion?.kind === "event") {
    eventId = count(await resolveEvent(db, occasion.event, form.performedOn || null));
    if (occasion.stage) stageId = await resolveStage(db, { eventId }, occasion.stage);
    if (venueId) {
      await db
        .update(events)
        .set({ venueId })
        .where(and(eq(events.id, eventId), isNull(events.venueId)));
    }
  }

  await db
    .update(djSets)
    .set({ festivalEditionId, eventId, stageId, venueId })
    .where(eq(djSets.id, setId));
  return stats;
}

/** Values for the editor form, read back from the set's links. */
export async function occasionForEditor(db: DbExecutor, setId: string): Promise<OccasionValues> {
  const [row] = await db
    .select({
      festival: festivals.name,
      year: festivalEditions.year,
      label: festivalEditions.label,
      event: events.name,
      stage: stages.name,
      venue: venues.name,
      city: venues.city,
      country: venues.countryCode,
    })
    .from(djSets)
    .leftJoin(festivalEditions, eq(festivalEditions.id, djSets.festivalEditionId))
    .leftJoin(festivals, eq(festivals.id, festivalEditions.festivalId))
    .leftJoin(events, eq(events.id, djSets.eventId))
    .leftJoin(stages, eq(stages.id, djSets.stageId))
    .leftJoin(venues, eq(venues.id, djSets.venueId))
    .where(eq(djSets.id, setId));
  return {
    kind: row?.festival ? "festival" : row?.event ? "event" : "none",
    festival: row?.festival ?? "",
    editionYear: row?.year ? String(row.year) : "",
    editionLabel: row?.label ?? "",
    event: row?.event ?? "",
    stage: row?.stage ?? "",
    venue: row?.venue ?? "",
    city: row?.city ?? "",
    country: row?.country ?? "",
  };
}

/* ---------- Publication ---------- */

async function setCounts(db: DbExecutor, where: SQL) {
  const [row] = await db
    .select({
      published: sql<number>`count(*) filter (where ${djSets.visibility} = 'published')`.mapWith(
        Number,
      ),
      indexable:
        sql<number>`count(*) filter (where ${djSets.visibility} = 'published' and ${djSets.indexable})`.mapWith(
          Number,
        ),
    })
    .from(djSets)
    .leftJoin(festivalEditions, eq(festivalEditions.id, djSets.festivalEditionId))
    .where(where);
  return { published: row?.published ?? 0, indexable: row?.indexable ?? 0 };
}

async function isMerged(db: DbExecutor, id: string) {
  const [row] = await db
    .select({ mergedIntoId: entities.mergedIntoId })
    .from(entities)
    .where(eq(entities.id, id));
  return Boolean(row?.mergedIntoId);
}

export async function refreshEditionPublication(db: DbExecutor, editionId: string) {
  const counts = await setCounts(db, eq(djSets.festivalEditionId, editionId));
  const result = evaluateOccasionPage({
    isMerged: await isMerged(db, editionId),
    publishedSets: counts.published,
    indexableSets: counts.indexable,
  });
  await db
    .update(festivalEditions)
    .set({ visibility: result.visibility, indexable: result.indexable })
    .where(eq(festivalEditions.id, editionId));
  return result;
}

export async function refreshFestivalPublication(db: DbExecutor, festivalId: string) {
  const counts = await setCounts(db, eq(festivalEditions.festivalId, festivalId));
  const result = evaluateOccasionPage({
    isMerged: await isMerged(db, festivalId),
    publishedSets: counts.published,
    indexableSets: counts.indexable,
  });
  await db
    .update(festivals)
    .set({ visibility: result.visibility, indexable: result.indexable })
    .where(eq(festivals.id, festivalId));
  return result;
}

export async function refreshEventPublication(db: DbExecutor, eventId: string) {
  const counts = await setCounts(db, eq(djSets.eventId, eventId));
  const result = evaluateOccasionPage({
    isMerged: await isMerged(db, eventId),
    publishedSets: counts.published,
    indexableSets: counts.indexable,
  });
  await db
    .update(events)
    .set({ visibility: result.visibility, indexable: result.indexable })
    .where(eq(events.id, eventId));
  return result;
}

export async function refreshOccasions(db: DbExecutor, links: OccasionLinks) {
  for (const id of links.editionIds) await refreshEditionPublication(db, id);
  for (const id of links.festivalIds) await refreshFestivalPublication(db, id);
  for (const id of links.eventIds) await refreshEventPublication(db, id);
  for (const id of links.venueIds) await refreshVenuePublication(db, id);
}

/** A venue page lists sets played there directly or at its events and festival editions. */
export function setsAtVenue(venueId: string) {
  return or(
    eq(djSets.venueId, venueId),
    inArray(djSets.eventId, eventsAtVenue(venueId)),
    inArray(djSets.festivalEditionId, editionsAtVenue(venueId)),
  );
}

function eventsAtVenue(venueId: string) {
  return sql`(select ${events.id} from ${events} where ${events.venueId} = ${venueId})`;
}

function editionsAtVenue(venueId: string) {
  return sql`(select ${festivalEditions.id} from ${festivalEditions} where ${festivalEditions.venueId} = ${venueId})`;
}

export async function refreshVenuePublication(db: DbExecutor, venueId: string) {
  const counts = await setCounts(db, setsAtVenue(venueId) ?? eq(djSets.venueId, venueId));
  const result = evaluateOccasionPage({
    isMerged: await isMerged(db, venueId),
    publishedSets: counts.published,
    indexableSets: counts.indexable,
  });
  await db
    .update(venues)
    .set({ visibility: result.visibility, indexable: result.indexable })
    .where(eq(venues.id, venueId));
  return result;
}

export function mergeLinks(...all: OccasionLinks[]): OccasionLinks {
  return {
    festivalIds: new Set(all.flatMap((l) => [...l.festivalIds])),
    editionIds: new Set(all.flatMap((l) => [...l.editionIds])),
    eventIds: new Set(all.flatMap((l) => [...l.eventIds])),
    venueIds: new Set(all.flatMap((l) => [...l.venueIds])),
  };
}

/** Editions of a festival that are not merged — used by merges in the review queue. */
export async function liveEditionsOf(db: DbExecutor, festivalId: string, exceptId?: string) {
  return db
    .select({ id: festivalEditions.id, slug: festivalEditions.slug })
    .from(festivalEditions)
    .innerJoin(entities, eq(entities.id, festivalEditions.id))
    .where(
      and(
        eq(festivalEditions.festivalId, festivalId),
        isNull(entities.mergedIntoId),
        exceptId ? ne(festivalEditions.id, exceptId) : undefined,
      ),
    )
    .orderBy(asc(festivalEditions.year));
}
