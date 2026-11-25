import { and, asc, count, desc, eq, isNotNull, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  ADMIN_PAGE_SIZE,
  diffFields,
  entityConfig,
  type EntityKind,
  type EntityStatusFilter,
  type FieldChange,
} from "@/features/admin/entity-config";
import { editionName } from "@/features/occasions/seo";
import { normalizeName } from "@/lib/text/normalize";
import { refreshArtistPublication } from "@/server/catalog/artists";
import {
  refreshEditionPublication,
  refreshEventPublication,
  refreshFestivalPublication,
  refreshVenuePublication,
} from "@/server/catalog/occasions";
import { refreshTrackPublication } from "@/server/catalog/tracks";
import {
  aliases,
  artists,
  djSetArtists,
  djSets,
  entities,
  events,
  festivalEditions,
  festivals,
  matchCandidates,
  trackArtists,
  tracklistEntries,
  tracks,
  venues,
} from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { addAlias } from "@/server/entities/registry";

function plural(n: number | string | undefined | null, noun: string): string {
  const value = Number(n ?? 0);
  return `${value} ${noun}${value === 1 ? "" : "s"}`;
}

/**
 * Admin view and editing of catalogue records. Names are kept with their normalised form, so
 * matching and search stay right; addresses never change on edit.
 */

/* ---------- Reading ---------- */

type Row = {
  id: string;
  name: string;
  subtitle: string | null;
  visibility: string;
  indexable: boolean;
  mergedIntoId: string | null;
  updatedAt: Date;
};

const pattern = (q: string) => `%${normalizeName(q)}%`;

function statusWhere(filter: EntityStatusFilter, t: { visibility: AnyPgColumn }): SQL | undefined {
  switch (filter) {
    case "public":
      return and(eq(t.visibility, "published"), isNull(entities.mergedIntoId));
    case "draft":
      return and(ne(t.visibility, "published"), isNull(entities.mergedIntoId));
    case "merged":
      return isNotNull(entities.mergedIntoId);
    default:
      return undefined;
  }
}

function aliasHit(q: string) {
  return sql`EXISTS (SELECT 1 FROM aliases al WHERE al.entity_id = ${entities.id} AND al.name_normalized LIKE ${pattern(q)})`;
}

/** One page of records of a kind, searchable by name and alias, filterable by status. */
export async function listEntities(
  db: DbExecutor,
  kind: EntityKind,
  options: { q?: string; status?: EntityStatusFilter; page?: number },
): Promise<{ rows: Row[]; hasMore: boolean; page: number }> {
  const page = Math.max(1, Math.min(options.page ?? 1, 500));
  const q = options.q && normalizeName(options.q) ? options.q : "";
  const status = options.status ?? "all";
  const paging = { offset: (page - 1) * ADMIN_PAGE_SIZE, limit: ADMIN_PAGE_SIZE + 1 };
  let rows: Row[];

  switch (kind) {
    case "artist":
      rows = await db
        .select({
          id: artists.id,
          name: artists.name,
          subtitle: sql<
            string | null
          >`(SELECT COUNT(*)::text || CASE WHEN COUNT(*) = 1 THEN ' set' ELSE ' sets' END FROM dj_set_artists d WHERE d.artist_id = ${artists.id})`,
          visibility: artists.visibility,
          indexable: artists.indexable,
          mergedIntoId: entities.mergedIntoId,
          updatedAt: artists.updatedAt,
        })
        .from(artists)
        .innerJoin(entities, eq(entities.id, artists.id))
        .where(
          and(
            q ? or(sql`${artists.nameNormalized} LIKE ${pattern(q)}`, aliasHit(q)) : undefined,
            statusWhere(status, artists),
          ),
        )
        .orderBy(asc(artists.nameNormalized))
        .offset(paging.offset)
        .limit(paging.limit);
      break;
    case "track":
      rows = await db
        .select({
          id: tracks.id,
          name: sql<string>`${tracks.title} || COALESCE(' (' || ${tracks.version} || ')', '')`,
          subtitle: sql<
            string | null
          >`(SELECT string_agg(a.name, ', ') FROM track_artists ta JOIN artists a ON a.id = ta.artist_id WHERE ta.track_id = ${tracks.id} AND ta.role = 'main')`,
          visibility: tracks.visibility,
          indexable: tracks.indexable,
          mergedIntoId: entities.mergedIntoId,
          updatedAt: tracks.updatedAt,
        })
        .from(tracks)
        .innerJoin(entities, eq(entities.id, tracks.id))
        .where(
          and(
            q
              ? or(
                  sql`${tracks.titleNormalized} LIKE ${pattern(q)}`,
                  sql`EXISTS (SELECT 1 FROM track_artists ta JOIN artists a ON a.id = ta.artist_id WHERE ta.track_id = ${tracks.id} AND a.name_normalized LIKE ${pattern(q)})`,
                  aliasHit(q),
                )
              : undefined,
            statusWhere(status, tracks),
          ),
        )
        .orderBy(asc(tracks.titleNormalized), asc(tracks.id))
        .offset(paging.offset)
        .limit(paging.limit);
      break;
    case "festival":
      rows = await db
        .select({
          id: festivals.id,
          name: festivals.name,
          subtitle: sql<
            string | null
          >`(SELECT string_agg(fe.year::text || COALESCE(' ' || fe.label, ''), ', ' ORDER BY fe.year DESC) FROM festival_editions fe WHERE fe.festival_id = ${festivals.id})`,
          visibility: festivals.visibility,
          indexable: festivals.indexable,
          mergedIntoId: entities.mergedIntoId,
          updatedAt: festivals.updatedAt,
        })
        .from(festivals)
        .innerJoin(entities, eq(entities.id, festivals.id))
        .where(
          and(
            q ? or(sql`${festivals.nameNormalized} LIKE ${pattern(q)}`, aliasHit(q)) : undefined,
            statusWhere(status, festivals),
          ),
        )
        .orderBy(asc(festivals.nameNormalized))
        .offset(paging.offset)
        .limit(paging.limit);
      break;
    case "edition":
      rows = await db
        .select({
          id: festivalEditions.id,
          name: sql<string>`${festivals.name} || ' ' || ${festivalEditions.year} || COALESCE(' ' || ${festivalEditions.label}, '')`,
          subtitle: sql<string | null>`NULL`,
          visibility: festivalEditions.visibility,
          indexable: festivalEditions.indexable,
          mergedIntoId: entities.mergedIntoId,
          updatedAt: festivalEditions.updatedAt,
        })
        .from(festivalEditions)
        .innerJoin(festivals, eq(festivals.id, festivalEditions.festivalId))
        .innerJoin(entities, eq(entities.id, festivalEditions.id))
        .where(
          and(
            q ? sql`${festivals.nameNormalized} LIKE ${pattern(q)}` : undefined,
            statusWhere(status, festivalEditions),
          ),
        )
        .orderBy(asc(festivals.nameNormalized), desc(festivalEditions.year))
        .offset(paging.offset)
        .limit(paging.limit);
      break;
    case "event":
      rows = await db
        .select({
          id: events.id,
          name: events.name,
          subtitle: sql<string | null>`COALESCE(${events.startsOn}::text, 'no date')`,
          visibility: events.visibility,
          indexable: events.indexable,
          mergedIntoId: entities.mergedIntoId,
          updatedAt: events.updatedAt,
        })
        .from(events)
        .innerJoin(entities, eq(entities.id, events.id))
        .where(
          and(
            q ? or(sql`${events.nameNormalized} LIKE ${pattern(q)}`, aliasHit(q)) : undefined,
            statusWhere(status, events),
          ),
        )
        .orderBy(sql`${events.startsOn} DESC NULLS LAST`, asc(events.nameNormalized))
        .offset(paging.offset)
        .limit(paging.limit);
      break;
    case "venue":
      rows = await db
        .select({
          id: venues.id,
          name: venues.name,
          subtitle: sql<
            string | null
          >`NULLIF(concat_ws(', ', ${venues.city}, ${venues.countryCode}), '')`,
          visibility: venues.visibility,
          indexable: venues.indexable,
          mergedIntoId: entities.mergedIntoId,
          updatedAt: venues.updatedAt,
        })
        .from(venues)
        .innerJoin(entities, eq(entities.id, venues.id))
        .where(
          and(
            q
              ? or(
                  sql`${venues.nameNormalized} LIKE ${pattern(q)}`,
                  sql`LOWER(COALESCE(${venues.city}, '')) LIKE ${`%${q.trim().toLowerCase()}%`}`,
                  aliasHit(q),
                )
              : undefined,
            statusWhere(status, venues),
          ),
        )
        .orderBy(asc(venues.nameNormalized))
        .offset(paging.offset)
        .limit(paging.limit);
      break;
  }
  return { rows: rows.slice(0, ADMIN_PAGE_SIZE), hasMore: rows.length > ADMIN_PAGE_SIZE, page };
}

export type EntityDetail = {
  kind: EntityKind;
  id: string;
  title: string;
  values: Record<string, string>;
  visibility: string;
  indexable: boolean;
  mergedIntoId: string | null;
  publicPath: string | null;
  aliases: { id: string; name: string }[];
  /** Plain facts for the side panel, e.g. ["3 published sets"]. */
  facts: string[];
  pendingReviews: number;
};

const s = (value: string | number | null | undefined) =>
  value === null || value === undefined ? "" : String(value);

export async function getEntityDetail(
  db: DbExecutor,
  kind: EntityKind,
  id: string,
): Promise<EntityDetail | null> {
  const [entity] = await db.select().from(entities).where(eq(entities.id, id));
  if (!entity) return null;
  const aliasRows =
    kind === "edition"
      ? []
      : await db
          .select({ id: aliases.id, name: aliases.name })
          .from(aliases)
          .where(eq(aliases.entityId, id))
          .orderBy(asc(aliases.name));
  const [pending] = await db
    .select({ n: count() })
    .from(matchCandidates)
    .where(
      and(
        eq(matchCandidates.status, "pending"),
        or(eq(matchCandidates.subjectId, id), eq(matchCandidates.candidateId, id)),
      ),
    );
  const base = {
    kind,
    id,
    mergedIntoId: entity.mergedIntoId,
    aliases: aliasRows,
    pendingReviews: pending?.n ?? 0,
  };
  const published = (visibility: string) => visibility === "published" && !entity.mergedIntoId;

  switch (kind) {
    case "artist": {
      const [row] = await db.select().from(artists).where(eq(artists.id, id));
      if (!row) return null;
      const [sets] = await db
        .select({ n: count() })
        .from(djSetArtists)
        .where(eq(djSetArtists.artistId, id));
      const [credits] = await db
        .select({ n: count() })
        .from(trackArtists)
        .where(eq(trackArtists.artistId, id));
      return {
        ...base,
        title: row.name,
        values: { name: row.name, countryCode: s(row.countryCode) },
        visibility: row.visibility,
        indexable: row.indexable,
        publicPath: published(row.visibility) ? `/artists/${row.slug}` : null,
        facts: [`${plural(sets?.n, "set")} as performer`, plural(credits?.n, "track credit")],
      };
    }
    case "track": {
      const [row] = await db.select().from(tracks).where(eq(tracks.id, id));
      if (!row) return null;
      const [plays] = await db
        .select({ n: count() })
        .from(tracklistEntries)
        .where(eq(tracklistEntries.trackId, id));
      const credits = await db
        .select({ name: artists.name, role: trackArtists.role })
        .from(trackArtists)
        .innerJoin(artists, eq(artists.id, trackArtists.artistId))
        .where(eq(trackArtists.trackId, id))
        .orderBy(asc(trackArtists.position));
      return {
        ...base,
        title: row.version ? `${row.title} (${row.version})` : row.title,
        values: {
          title: row.title,
          version: s(row.version),
          labelName: s(row.labelName),
          releaseYear: s(row.releaseYear),
        },
        visibility: row.visibility,
        indexable: row.indexable,
        publicPath: published(row.visibility) ? `/tracks/${row.slug}` : null,
        facts: [
          credits.map((c) => (c.role === "main" ? c.name : `${c.name} (${c.role})`)).join(", ") ||
            "No credits",
          `${plays?.n ?? 0} verified plays in tracklists`,
        ],
      };
    }
    case "festival": {
      const [row] = await db.select().from(festivals).where(eq(festivals.id, id));
      if (!row) return null;
      const editions = await db
        .select({
          id: festivalEditions.id,
          year: festivalEditions.year,
          label: festivalEditions.label,
        })
        .from(festivalEditions)
        .where(eq(festivalEditions.festivalId, id))
        .orderBy(desc(festivalEditions.year));
      return {
        ...base,
        title: row.name,
        values: { name: row.name },
        visibility: row.visibility,
        indexable: row.indexable,
        publicPath: published(row.visibility) ? `/festivals/${row.slug}` : null,
        facts:
          editions.length > 0
            ? editions.map((e) => `edition:${e.id}:${editionName(row.name, e.year, e.label)}`)
            : ["No editions"],
      };
    }
    case "edition": {
      const [row] = await db
        .select({ edition: festivalEditions, festival: festivals })
        .from(festivalEditions)
        .innerJoin(festivals, eq(festivals.id, festivalEditions.festivalId))
        .where(eq(festivalEditions.id, id));
      if (!row) return null;
      const [sets] = await db
        .select({ n: count() })
        .from(djSets)
        .where(eq(djSets.festivalEditionId, id));
      return {
        ...base,
        title: editionName(row.festival.name, row.edition.year, row.edition.label),
        values: {
          label: s(row.edition.label),
          startsOn: s(row.edition.startsOn),
          endsOn: s(row.edition.endsOn),
        },
        visibility: row.edition.visibility,
        indexable: row.edition.indexable,
        publicPath:
          published(row.edition.visibility) && row.festival.visibility === "published"
            ? `/festivals/${row.festival.slug}/${row.edition.slug}`
            : null,
        facts: [`festival:${row.festival.id}:${row.festival.name}`, plural(sets?.n, "set")],
      };
    }
    case "event": {
      const [row] = await db.select().from(events).where(eq(events.id, id));
      if (!row) return null;
      const [sets] = await db.select({ n: count() }).from(djSets).where(eq(djSets.eventId, id));
      return {
        ...base,
        title: row.name,
        values: { name: row.name, startsOn: s(row.startsOn) },
        visibility: row.visibility,
        indexable: row.indexable,
        publicPath: published(row.visibility) ? `/events/${row.slug}` : null,
        facts: [plural(sets?.n, "set")],
      };
    }
    case "venue": {
      const [row] = await db.select().from(venues).where(eq(venues.id, id));
      if (!row) return null;
      const [sets] = await db.select({ n: count() }).from(djSets).where(eq(djSets.venueId, id));
      return {
        ...base,
        title: row.name,
        values: { name: row.name, city: s(row.city), countryCode: s(row.countryCode) },
        visibility: row.visibility,
        indexable: row.indexable,
        publicPath: published(row.visibility) ? `/venues/${row.slug}` : null,
        facts: [plural(sets?.n, "set")],
      };
    }
  }
}

/* ---------- Editing ---------- */

export type EditResult =
  | { ok: true; changes: FieldChange[]; title: string }
  | { ok: false; message: string; field?: string };

async function nameTakenBy(
  db: DbExecutor,
  kind: "artist" | "festival" | "venue",
  id: string,
  name: string,
) {
  const normalized = normalizeName(name);
  const table = kind === "artist" ? artists : kind === "festival" ? festivals : venues;
  const [row] = await db
    .select({ id: table.id })
    .from(table)
    .innerJoin(entities, eq(entities.id, table.id))
    .where(
      and(eq(table.nameNormalized, normalized), ne(table.id, id), isNull(entities.mergedIntoId)),
    );
  return row ?? null;
}

/** Applies validated field changes. Returns the list of changes (for the audit log). */
export async function updateEntity(
  db: DbExecutor,
  kind: EntityKind,
  id: string,
  input: Record<string, unknown>,
): Promise<EditResult> {
  const config = entityConfig[kind];
  const parsed = config.schema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      message: issue?.message ?? "Check the form.",
      field: String(issue?.path[0] ?? ""),
    };
  }
  const detail = await getEntityDetail(db, kind, id);
  if (!detail) return { ok: false, message: "This record no longer exists." };
  if (detail.mergedIntoId)
    return {
      ok: false,
      message: "This record was merged into another one. Edit that one instead.",
    };
  const next = Object.fromEntries(
    Object.entries(parsed.data as Record<string, string>).map(([k, v]) => [k, String(v ?? "")]),
  );
  const changes = diffFields(kind, detail.values, next);
  if (changes.length === 0) return { ok: true, changes, title: detail.title };
  const n = (v: string) => (v === "" ? null : v);

  if (
    (kind === "artist" || kind === "festival" || kind === "venue") &&
    next.name &&
    normalizeName(next.name) !== normalizeName(detail.values.name ?? "")
  ) {
    const taken = await nameTakenBy(db, kind, id, next.name);
    if (taken) {
      return {
        ok: false,
        field: "name",
        message:
          "Another record already has this name. If they are the same, merge them in Review instead.",
      };
    }
  }

  switch (kind) {
    case "artist":
      await db
        .update(artists)
        .set({
          name: next.name,
          nameNormalized: normalizeName(next.name ?? ""),
          countryCode: n(next.countryCode ?? ""),
        })
        .where(eq(artists.id, id));
      await refreshArtistPublication(db, id);
      break;
    case "track":
      await db
        .update(tracks)
        .set({
          title: next.title,
          titleNormalized: normalizeName(next.title ?? ""),
          version: n(next.version ?? ""),
          labelName: n(next.labelName ?? ""),
          releaseYear: next.releaseYear ? Number(next.releaseYear) : null,
        })
        .where(eq(tracks.id, id));
      await refreshTrackPublication(db, id);
      break;
    case "festival":
      await db
        .update(festivals)
        .set({ name: next.name, nameNormalized: normalizeName(next.name ?? "") })
        .where(eq(festivals.id, id));
      await refreshFestivalPublication(db, id);
      break;
    case "edition":
      await db
        .update(festivalEditions)
        .set({
          label: n(next.label ?? ""),
          startsOn: n(next.startsOn ?? ""),
          endsOn: n(next.endsOn ?? ""),
        })
        .where(eq(festivalEditions.id, id));
      await refreshEditionPublication(db, id);
      break;
    case "event":
      await db
        .update(events)
        .set({
          name: next.name,
          nameNormalized: normalizeName(next.name ?? ""),
          startsOn: n(next.startsOn ?? ""),
        })
        .where(eq(events.id, id));
      await refreshEventPublication(db, id);
      break;
    case "venue":
      await db
        .update(venues)
        .set({
          name: next.name,
          nameNormalized: normalizeName(next.name ?? ""),
          city: n(next.city ?? ""),
          countryCode: n(next.countryCode ?? ""),
        })
        .where(eq(venues.id, id));
      await refreshVenuePublication(db, id);
      break;
  }
  return { ok: true, changes, title: detail.title };
}

/** Adds an alternative name. A name another record of the same kind uses is a merge, not an alias. */
export async function addEntityAlias(
  db: DbExecutor,
  kind: Exclude<EntityKind, "edition">,
  id: string,
  name: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const normalized = normalizeName(name);
  if (!normalized) return { ok: false, message: "Type the alternative name." };
  if (name.trim().length > 200) return { ok: false, message: "Use at most 200 characters." };
  const detail = await getEntityDetail(db, kind, id);
  if (!detail) return { ok: false, message: "This record no longer exists." };
  const ownName = detail.values.name ?? detail.values.title ?? "";
  if (normalizeName(ownName) === normalized)
    return { ok: false, message: "That is already the record's name." };
  if (kind !== "track") {
    const taken = kind === "event" ? null : await nameTakenBy(db, kind, id, name);
    const sameKindAlias = await db
      .select({ id: aliases.entityId })
      .from(aliases)
      .innerJoin(entities, eq(entities.id, aliases.entityId))
      .where(
        and(
          eq(aliases.nameNormalized, normalized),
          eq(entities.kind, kind),
          ne(aliases.entityId, id),
        ),
      );
    if (taken || sameKindAlias.length > 0) {
      return {
        ok: false,
        message:
          "Another record already uses this name. If they are the same, merge them in Review.",
      };
    }
  }
  await addAlias(db, { entityId: id, name, type: "alternate_name", source: "editor" });
  return { ok: true };
}

export async function removeEntityAlias(
  db: DbExecutor,
  id: string,
  aliasId: string,
): Promise<string | null> {
  const [row] = await db
    .delete(aliases)
    .where(and(eq(aliases.id, aliasId), eq(aliases.entityId, id)))
    .returning({ name: aliases.name });
  return row?.name ?? null;
}

/* ---------- Dashboard ---------- */

export async function adminDashboardCounts(db: DbExecutor) {
  const one = async (query: Promise<{ n: number }[]>) => (await query)[0]?.n ?? 0;
  const [reviews, drafts, published] = await Promise.all([
    one(
      db.select({ n: count() }).from(matchCandidates).where(eq(matchCandidates.status, "pending")),
    ),
    one(db.select({ n: count() }).from(djSets).where(eq(djSets.visibility, "draft"))),
    one(db.select({ n: count() }).from(djSets).where(eq(djSets.visibility, "published"))),
  ]);
  const raw = await db.execute<{ moderation: number; reports: number }>(sql`
    SELECT
      (SELECT COUNT(*) FROM submissions WHERE status IN ('submitted', 'under_review', 'needs_evidence'))::int AS moderation,
      (SELECT COUNT(*) FROM content_reports WHERE status = 'open')::int AS reports`);
  const extra = raw.rows[0];
  return {
    reviews,
    drafts,
    published,
    moderation: extra?.moderation ?? 0,
    reports: extra?.reports ?? 0,
  };
}
