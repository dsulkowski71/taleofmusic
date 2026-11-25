import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { slugSchema } from "@/lib/validation/common";
import {
  aliases,
  artists,
  djSetArtists,
  djSets,
  entities,
  events,
  festivalEditions,
  festivals,
  slugRedirects,
  stages,
  venues,
} from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { setsAtVenue } from "@/server/catalog/occasions";

/**
 * Public festival, edition and event pages. Only published records are shown; merged records
 * and old addresses redirect to the record that replaced them.
 */

type Lookup<T> =
  { kind: "found"; page: T } | { kind: "redirect"; path: string } | { kind: "not_found" };

export type PlaceInfo = { name: string; city: string | null; countryCode: string | null } | null;

export type OccasionSet = {
  slug: string;
  displayTitle: string;
  performedOn: string | null;
  performers: { name: string; slug: string; isPublic: boolean }[];
  stage: string | null;
};

async function finalId(db: DbExecutor, id: string): Promise<string> {
  let current = id;
  for (let hop = 0; hop < 5; hop += 1) {
    const [row] = await db
      .select({ mergedIntoId: entities.mergedIntoId })
      .from(entities)
      .where(eq(entities.id, current));
    if (!row?.mergedIntoId) break;
    current = row.mergedIntoId;
  }
  return current;
}

async function redirectTarget(db: DbExecutor, kind: "festival" | "event" | "venue", slug: string) {
  const [row] = await db
    .select({ entityId: slugRedirects.entityId })
    .from(slugRedirects)
    .where(and(eq(slugRedirects.kind, kind), eq(slugRedirects.oldSlug, slug)));
  return row ? finalId(db, row.entityId) : null;
}

async function setsWhere(db: DbExecutor, where: SQL | undefined): Promise<OccasionSet[]> {
  const rows = await db
    .select({
      id: djSets.id,
      slug: djSets.slug,
      displayTitle: djSets.displayTitle,
      performedOn: djSets.performedOn,
      stage: stages.name,
    })
    .from(djSets)
    .leftJoin(stages, eq(stages.id, djSets.stageId))
    .where(and(where, eq(djSets.visibility, "published")))
    .orderBy(asc(djSets.performedOn), asc(djSets.displayTitle));
  if (rows.length === 0) return [];
  const performerRows = await db
    .select({
      setId: djSetArtists.djSetId,
      name: artists.name,
      slug: artists.slug,
      visibility: artists.visibility,
    })
    .from(djSetArtists)
    .innerJoin(artists, eq(artists.id, djSetArtists.artistId))
    .where(
      inArray(
        djSetArtists.djSetId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(djSetArtists.position));
  return rows.map(({ id, ...row }) => ({
    ...row,
    performers: performerRows
      .filter((p) => p.setId === id)
      .map((p) => ({ name: p.name, slug: p.slug, isPublic: p.visibility === "published" })),
  }));
}

async function aliasNames(db: DbExecutor, id: string) {
  const rows = await db
    .select({ name: aliases.name })
    .from(aliases)
    .where(eq(aliases.entityId, id))
    .orderBy(asc(aliases.name));
  return rows.map((r) => r.name);
}

/* ---------- Festivals ---------- */

export type PublicFestival = {
  id: string;
  slug: string;
  name: string;
  indexable: boolean;
  aliases: string[];
  editions: {
    slug: string;
    year: number;
    label: string | null;
    sets: number;
    place: PlaceInfo;
  }[];
};

export async function getPublicFestivalBySlug(
  db: DbExecutor,
  slug: string,
): Promise<Lookup<PublicFestival>> {
  if (!slugSchema.safeParse(slug).success) return { kind: "not_found" };
  const [row] = await db.select().from(festivals).where(eq(festivals.slug, slug));
  const targetId = row ? await finalId(db, row.id) : await redirectTarget(db, "festival", slug);
  if (!targetId) return { kind: "not_found" };
  if (!row || targetId !== row.id) {
    const [target] = await db
      .select({ slug: festivals.slug, visibility: festivals.visibility })
      .from(festivals)
      .where(eq(festivals.id, targetId));
    return target && target.visibility === "published" && target.slug !== slug
      ? { kind: "redirect", path: `/festivals/${target.slug}` }
      : { kind: "not_found" };
  }
  if (row.visibility !== "published") return { kind: "not_found" };

  const editionRows = await db
    .select({
      slug: festivalEditions.slug,
      year: festivalEditions.year,
      label: festivalEditions.label,
      sets: sql<number>`count(${djSets.id}) filter (where ${djSets.visibility} = 'published')`.mapWith(
        Number,
      ),
      venueName: venues.name,
      venueCity: venues.city,
      venueCountry: venues.countryCode,
    })
    .from(festivalEditions)
    .leftJoin(djSets, eq(djSets.festivalEditionId, festivalEditions.id))
    .leftJoin(venues, eq(venues.id, festivalEditions.venueId))
    .where(
      and(eq(festivalEditions.festivalId, row.id), eq(festivalEditions.visibility, "published")),
    )
    .groupBy(festivalEditions.id, venues.id)
    .orderBy(desc(festivalEditions.year), asc(festivalEditions.label));

  return {
    kind: "found",
    page: {
      id: row.id,
      slug: row.slug,
      name: row.name,
      indexable: row.indexable,
      aliases: await aliasNames(db, row.id),
      editions: editionRows.map((e) => ({
        slug: e.slug,
        year: e.year,
        label: e.label,
        sets: e.sets,
        place: e.venueName
          ? { name: e.venueName, city: e.venueCity, countryCode: e.venueCountry }
          : null,
      })),
    },
  };
}

export type PublicEdition = {
  festival: { name: string; slug: string };
  slug: string;
  year: number;
  label: string | null;
  startsOn: string | null;
  endsOn: string | null;
  place: PlaceInfo;
  indexable: boolean;
  sets: OccasionSet[];
};

export async function getPublicEdition(
  db: DbExecutor,
  festivalSlug: string,
  editionSlug: string,
): Promise<Lookup<PublicEdition>> {
  if (!slugSchema.safeParse(editionSlug).success) return { kind: "not_found" };
  const festival = await getPublicFestivalBySlug(db, festivalSlug);
  if (festival.kind === "redirect") {
    return { kind: "redirect", path: `${festival.path}/${editionSlug}` };
  }
  if (festival.kind === "not_found") return { kind: "not_found" };

  const [row] = await db
    .select({ edition: festivalEditions, venue: venues })
    .from(festivalEditions)
    .leftJoin(venues, eq(venues.id, festivalEditions.venueId))
    .where(
      and(
        eq(festivalEditions.festivalId, festival.page.id),
        eq(festivalEditions.slug, editionSlug),
      ),
    );
  if (!row) return { kind: "not_found" };
  const targetId = await finalId(db, row.edition.id);
  if (targetId !== row.edition.id) {
    const [target] = await db
      .select({ slug: festivalEditions.slug, festivalSlug: festivals.slug })
      .from(festivalEditions)
      .innerJoin(festivals, eq(festivals.id, festivalEditions.festivalId))
      .where(and(eq(festivalEditions.id, targetId), eq(festivalEditions.visibility, "published")));
    return target
      ? { kind: "redirect", path: `/festivals/${target.festivalSlug}/${target.slug}` }
      : { kind: "not_found" };
  }
  if (row.edition.visibility !== "published") return { kind: "not_found" };

  return {
    kind: "found",
    page: {
      festival: { name: festival.page.name, slug: festival.page.slug },
      slug: row.edition.slug,
      year: row.edition.year,
      label: row.edition.label,
      startsOn: row.edition.startsOn,
      endsOn: row.edition.endsOn,
      place: row.venue
        ? { name: row.venue.name, city: row.venue.city, countryCode: row.venue.countryCode }
        : null,
      indexable: row.edition.indexable,
      sets: await setsWhere(db, eq(djSets.festivalEditionId, row.edition.id)),
    },
  };
}

/* ---------- Events ---------- */

export type PublicEvent = {
  slug: string;
  name: string;
  startsOn: string | null;
  place: PlaceInfo;
  indexable: boolean;
  aliases: string[];
  sets: OccasionSet[];
};

export async function getPublicEventBySlug(
  db: DbExecutor,
  slug: string,
): Promise<Lookup<PublicEvent>> {
  if (!slugSchema.safeParse(slug).success) return { kind: "not_found" };
  const [row] = await db
    .select({ event: events, venue: venues })
    .from(events)
    .leftJoin(venues, eq(venues.id, events.venueId))
    .where(eq(events.slug, slug));
  const targetId = row ? await finalId(db, row.event.id) : await redirectTarget(db, "event", slug);
  if (!targetId) return { kind: "not_found" };
  if (!row || targetId !== row.event.id) {
    const [target] = await db
      .select({ slug: events.slug, visibility: events.visibility })
      .from(events)
      .where(eq(events.id, targetId));
    return target && target.visibility === "published" && target.slug !== slug
      ? { kind: "redirect", path: `/events/${target.slug}` }
      : { kind: "not_found" };
  }
  if (row.event.visibility !== "published") return { kind: "not_found" };
  return {
    kind: "found",
    page: {
      slug: row.event.slug,
      name: row.event.name,
      startsOn: row.event.startsOn,
      place: row.venue
        ? { name: row.venue.name, city: row.venue.city, countryCode: row.venue.countryCode }
        : null,
      indexable: row.event.indexable,
      aliases: await aliasNames(db, row.event.id),
      sets: await setsWhere(db, eq(djSets.eventId, row.event.id)),
    },
  };
}

/* ---------- Lists and sitemap ---------- */

export async function listPublicFestivals(db: DbExecutor, limit = 200, offset = 0) {
  return db
    .select({
      slug: festivals.slug,
      name: festivals.name,
      editions:
        sql<number>`count(distinct ${festivalEditions.id}) filter (where ${festivalEditions.visibility} = 'published')`.mapWith(
          Number,
        ),
    })
    .from(festivals)
    .leftJoin(festivalEditions, eq(festivalEditions.festivalId, festivals.id))
    .where(eq(festivals.visibility, "published"))
    .groupBy(festivals.id)
    .orderBy(asc(festivals.nameNormalized), asc(festivals.id))
    .limit(limit)
    .offset(offset);
}

export async function listPublicEvents(db: DbExecutor, limit = 200, offset = 0) {
  return db
    .select({
      slug: events.slug,
      name: events.name,
      startsOn: events.startsOn,
      venue: venues.name,
      city: venues.city,
    })
    .from(events)
    .leftJoin(venues, eq(venues.id, events.venueId))
    .where(eq(events.visibility, "published"))
    .orderBy(sql`${events.startsOn} desc nulls last`, asc(events.nameNormalized), asc(events.id))
    .limit(limit)
    .offset(offset);
}

export async function listIndexableFestivals(db: DbExecutor) {
  return db
    .select({ slug: festivals.slug, updatedAt: festivals.updatedAt })
    .from(festivals)
    .where(and(eq(festivals.visibility, "published"), eq(festivals.indexable, true)))
    .limit(10_000);
}

/** Edition paths are relative to the festivals section: "<festival>/<edition>". */
export async function listIndexableEditions(db: DbExecutor) {
  const rows = await db
    .select({
      festivalSlug: festivals.slug,
      slug: festivalEditions.slug,
      updatedAt: festivalEditions.updatedAt,
    })
    .from(festivalEditions)
    .innerJoin(festivals, eq(festivals.id, festivalEditions.festivalId))
    .where(
      and(
        eq(festivalEditions.visibility, "published"),
        eq(festivalEditions.indexable, true),
        eq(festivals.visibility, "published"),
      ),
    )
    .limit(10_000);
  return rows.map((r) => ({ slug: `${r.festivalSlug}/${r.slug}`, updatedAt: r.updatedAt }));
}

export async function listIndexableEvents(db: DbExecutor) {
  return db
    .select({ slug: events.slug, updatedAt: events.updatedAt })
    .from(events)
    .where(and(eq(events.visibility, "published"), eq(events.indexable, true)))
    .limit(10_000);
}

/* ---------- Venues ---------- */

export type PublicVenue = {
  slug: string;
  name: string;
  city: string | null;
  countryCode: string | null;
  indexable: boolean;
  aliases: string[];
  events: { slug: string; name: string; startsOn: string | null }[];
  editions: { path: string; name: string; year: number; label: string | null }[];
  sets: OccasionSet[];
};

export async function getPublicVenueBySlug(
  db: DbExecutor,
  slug: string,
): Promise<Lookup<PublicVenue>> {
  if (!slugSchema.safeParse(slug).success) return { kind: "not_found" };
  const [row] = await db.select().from(venues).where(eq(venues.slug, slug));
  const targetId = row ? await finalId(db, row.id) : await redirectTarget(db, "venue", slug);
  if (!targetId) return { kind: "not_found" };
  if (!row || targetId !== row.id) {
    const [target] = await db
      .select({ slug: venues.slug, visibility: venues.visibility })
      .from(venues)
      .where(eq(venues.id, targetId));
    return target && target.visibility === "published" && target.slug !== slug
      ? { kind: "redirect", path: `/venues/${target.slug}` }
      : { kind: "not_found" };
  }
  if (row.visibility !== "published") return { kind: "not_found" };

  const eventRows = await db
    .select({ slug: events.slug, name: events.name, startsOn: events.startsOn })
    .from(events)
    .where(and(eq(events.venueId, row.id), eq(events.visibility, "published")))
    .orderBy(sql`${events.startsOn} desc nulls last`);
  const editionRows = await db
    .select({
      festivalSlug: festivals.slug,
      slug: festivalEditions.slug,
      name: festivals.name,
      year: festivalEditions.year,
      label: festivalEditions.label,
    })
    .from(festivalEditions)
    .innerJoin(festivals, eq(festivals.id, festivalEditions.festivalId))
    .where(
      and(
        eq(festivalEditions.venueId, row.id),
        eq(festivalEditions.visibility, "published"),
        eq(festivals.visibility, "published"),
      ),
    )
    .orderBy(desc(festivalEditions.year));

  return {
    kind: "found",
    page: {
      slug: row.slug,
      name: row.name,
      city: row.city,
      countryCode: row.countryCode,
      indexable: row.indexable,
      aliases: await aliasNames(db, row.id),
      events: eventRows,
      editions: editionRows.map((e) => ({
        path: `/festivals/${e.festivalSlug}/${e.slug}`,
        name: e.name,
        year: e.year,
        label: e.label,
      })),
      sets: await setsWhere(db, setsAtVenue(row.id)),
    },
  };
}

export async function listIndexableVenues(db: DbExecutor) {
  return db
    .select({ slug: venues.slug, updatedAt: venues.updatedAt })
    .from(venues)
    .where(and(eq(venues.visibility, "published"), eq(venues.indexable, true)))
    .limit(10_000);
}
