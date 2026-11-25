import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  sql,
  type SQL,
  type SQLWrapper,
} from "drizzle-orm";
import {
  COUNT_CAP,
  GROUP_LIMIT,
  PAGE_SIZE,
  SEARCH_KINDS,
  type ParsedQuery,
  type SearchKind,
  type SetPlayedAt,
  type SetSort,
} from "@/features/search/query";
import type { DjSetSummary } from "@/features/dj-sets/types";
import { artists, djSets, events, festivals, tracks, venues } from "@/server/db/schema";
import type { DbExecutor } from "@/server/db/types";
import { summarizeSets } from "@/server/sets/public-sets";

/**
 * Global search over published, canonical records only: drafts and merged duplicates never
 * appear, and every result links to the record's canonical page. Names are matched on their
 * normalised form and on aliases, so "amelie lens" finds "Amélie Lens".
 *
 * Cost limits: short normalised queries, at most a few words, LIMIT on every query, counts capped,
 * pages capped, and a statement timeout for the whole search.
 */

export const SEARCH_TIMEOUT_MS = 3000;

export type SearchHit = {
  kind: SearchKind;
  href: string;
  title: string;
  /** Plain-text context, e.g. "Artist · 12 sets". Only stored facts. */
  subtitle: string | null;
  /** For sets: the card data, including how much of the tracklist is verified. */
  set?: DjSetSummary;
};

export type SetFilters = { sort: SetSort; year?: number; at: SetPlayedAt };

type KindQuery = {
  /** Published record matches all query words (name, aliases and context). */
  where: SQL;
  /** 0 = exact name, 1 = starts with / exact alias, 2 = word starts with, 3 = contains. */
  rank: SQL<number>;
};

/* ---------- SQL building blocks (inputs are normalised: letters, digits, spaces only) ---------- */

/**
 * Folds free-text columns that have no normalised copy (city, version) in SQL: lowercase and
 * common Latin diacritics removed — close to normalizeName() without needing database extensions.
 */
const FOLD_FROM = "àáâãäåāăąçćčďđèéêëēėęěìíîïīįłľĺñńňòóôõöøōőŕřśšşťţùúûüūůűųýÿźżž";
const FOLD_TO = "aaaaaaaaacccddeeeeeeeeiiiiiilllnnnoooooooorrsssttuuuuuuuuyyzzz";
function fold(expr: SQLWrapper): SQL {
  return sql`TRANSLATE(LOWER(COALESCE(${expr}, '')), ${FOLD_FROM}, ${FOLD_TO})`;
}

function allWords(haystack: SQL, words: string[]): SQL {
  return and(...words.map((word) => sql`${haystack} LIKE ${`%${word}%`}`)) ?? sql`false`;
}

function rankOf(name: SQLWrapper, aliasExact: SQL, q: string): SQL<number> {
  return sql<number>`CASE
    WHEN ${name} = ${q} THEN 0
    WHEN ${name} LIKE ${`${q}%`} OR ${aliasExact} THEN 1
    WHEN ${name} LIKE ${`% ${q}%`} THEN 2
    ELSE 3 END`.mapWith(Number);
}

const aliasText = (id: SQLWrapper) =>
  sql`COALESCE((SELECT string_agg(al.name_normalized, ' ') FROM aliases al WHERE al.entity_id = ${id}), '')`;
const aliasExact = (id: SQLWrapper, q: string) =>
  sql`EXISTS (SELECT 1 FROM aliases al WHERE al.entity_id = ${id} AND al.name_normalized = ${q})`;

function artistQuery(q: ParsedQuery): KindQuery {
  const hay = sql`(${artists.nameNormalized} || ' ' || ${aliasText(artists.id)})`;
  return {
    where: and(eq(artists.visibility, "published"), allWords(hay, q.words)) as SQL,
    rank: rankOf(artists.nameNormalized, aliasExact(artists.id, q.normalized), q.normalized),
  };
}

const PERFORMER_TEXT = sql`COALESCE((
  SELECT string_agg(a.name_normalized || ' ' || COALESCE((SELECT string_agg(al.name_normalized, ' ')
    FROM aliases al WHERE al.entity_id = a.id), ''), ' ')
  FROM dj_set_artists dsa JOIN artists a ON a.id = dsa.artist_id
  WHERE dsa.dj_set_id = "dj_sets"."id"), '')`;
const SET_OCCASION_TEXT = sql`COALESCE((
  SELECT f.name_normalized || ' ' || fe.year FROM festival_editions fe JOIN festivals f ON f.id = fe.festival_id
  WHERE fe.id = "dj_sets"."festival_edition_id"), '') || ' ' || COALESCE((
  SELECT e.name_normalized FROM events e WHERE e.id = "dj_sets"."event_id"), '')`;

function setQuery(q: ParsedQuery, filters?: SetFilters): KindQuery {
  const hay = sql`(${djSets.displayTitleNormalized} || ' ' || ${PERFORMER_TEXT} || ' ' || ${SET_OCCASION_TEXT})`;
  const conditions: (SQL | undefined)[] = [
    eq(djSets.visibility, "published"),
    allWords(hay, q.words),
  ];
  if (filters?.year) {
    conditions.push(sql`EXTRACT(YEAR FROM ${djSets.performedOn}) = ${filters.year}`);
  }
  if (filters?.at === "festival") conditions.push(isNotNull(djSets.festivalEditionId));
  if (filters?.at === "event") conditions.push(isNotNull(djSets.eventId));
  return {
    where: and(...conditions) as SQL,
    rank: rankOf(djSets.displayTitleNormalized, sql`false`, q.normalized),
  };
}

const TRACK_ARTIST_TEXT = sql`COALESCE((
  SELECT string_agg(a.name_normalized || ' ' || COALESCE((SELECT string_agg(al.name_normalized, ' ')
    FROM aliases al WHERE al.entity_id = a.id), ''), ' ')
  FROM track_artists ta JOIN artists a ON a.id = ta.artist_id
  WHERE ta.track_id = "tracks"."id"), '')`;

function trackQuery(q: ParsedQuery): KindQuery {
  const hay = sql`(${tracks.titleNormalized} || ' ' || ${fold(tracks.version)} || ' ' || ${TRACK_ARTIST_TEXT} || ' ' || ${aliasText(tracks.id)})`;
  return {
    where: and(eq(tracks.visibility, "published"), allWords(hay, q.words)) as SQL,
    rank: rankOf(tracks.titleNormalized, aliasExact(tracks.id, q.normalized), q.normalized),
  };
}

function festivalQuery(q: ParsedQuery): KindQuery {
  const years = sql`COALESCE((SELECT string_agg(fe.year::text, ' ') FROM festival_editions fe
    WHERE fe.festival_id = "festivals"."id" AND fe.visibility = 'published'), '')`;
  const hay = sql`(${festivals.nameNormalized} || ' ' || ${aliasText(festivals.id)} || ' ' || ${years})`;
  return {
    where: and(eq(festivals.visibility, "published"), allWords(hay, q.words)) as SQL,
    rank: rankOf(festivals.nameNormalized, aliasExact(festivals.id, q.normalized), q.normalized),
  };
}

function eventQuery(q: ParsedQuery): KindQuery {
  const hay = sql`(${events.nameNormalized} || ' ' || ${aliasText(events.id)} || ' ' ||
    COALESCE(TO_CHAR(${events.startsOn}, 'YYYY'), '') || ' ' ||
    COALESCE((SELECT v.name_normalized FROM venues v WHERE v.id = ${events.venueId}), ''))`;
  return {
    where: and(eq(events.visibility, "published"), allWords(hay, q.words)) as SQL,
    rank: rankOf(events.nameNormalized, aliasExact(events.id, q.normalized), q.normalized),
  };
}

function venueQuery(q: ParsedQuery): KindQuery {
  const hay = sql`(${venues.nameNormalized} || ' ' || ${aliasText(venues.id)} || ' ' || ${fold(venues.city)})`;
  return {
    where: and(eq(venues.visibility, "published"), allWords(hay, q.words)) as SQL,
    rank: rankOf(venues.nameNormalized, aliasExact(venues.id, q.normalized), q.normalized),
  };
}

/* ---------- Per-kind search ---------- */

type Page = { offset: number; limit: number; filters?: SetFilters };

async function findIds(
  db: DbExecutor,
  kind: SearchKind,
  q: ParsedQuery,
  page: Page,
): Promise<string[]> {
  switch (kind) {
    case "artist": {
      const k = artistQuery(q);
      const rows = await db
        .select({ id: artists.id })
        .from(artists)
        .where(k.where)
        .orderBy(k.rank, asc(artists.nameNormalized))
        .offset(page.offset)
        .limit(page.limit);
      return rows.map((r) => r.id);
    }
    case "set": {
      const k = setQuery(q, page.filters);
      const order =
        page.filters?.sort === "newest"
          ? [sql`${djSets.performedOn} DESC NULLS LAST`, desc(djSets.publishedAt)]
          : page.filters?.sort === "oldest"
            ? [sql`${djSets.performedOn} ASC NULLS LAST`, asc(djSets.publishedAt)]
            : [k.rank, desc(djSets.publishedAt)];
      const rows = await db
        .select({ id: djSets.id })
        .from(djSets)
        .where(k.where)
        .orderBy(...order, asc(djSets.id))
        .offset(page.offset)
        .limit(page.limit);
      return rows.map((r) => r.id);
    }
    case "track": {
      const k = trackQuery(q);
      const rows = await db
        .select({ id: tracks.id })
        .from(tracks)
        .where(k.where)
        .orderBy(k.rank, asc(tracks.titleNormalized), asc(tracks.id))
        .offset(page.offset)
        .limit(page.limit);
      return rows.map((r) => r.id);
    }
    case "festival": {
      const k = festivalQuery(q);
      const rows = await db
        .select({ id: festivals.id })
        .from(festivals)
        .where(k.where)
        .orderBy(k.rank, asc(festivals.nameNormalized))
        .offset(page.offset)
        .limit(page.limit);
      return rows.map((r) => r.id);
    }
    case "event": {
      const k = eventQuery(q);
      const rows = await db
        .select({ id: events.id })
        .from(events)
        .where(k.where)
        .orderBy(k.rank, sql`${events.startsOn} DESC NULLS LAST`, asc(events.id))
        .offset(page.offset)
        .limit(page.limit);
      return rows.map((r) => r.id);
    }
    case "venue": {
      const k = venueQuery(q);
      const rows = await db
        .select({ id: venues.id })
        .from(venues)
        .where(k.where)
        .orderBy(k.rank, asc(venues.nameNormalized))
        .offset(page.offset)
        .limit(page.limit);
      return rows.map((r) => r.id);
    }
  }
}

/** Number of matches, counted only up to COUNT_CAP + 1 to keep it cheap. */
async function countMatches(
  db: DbExecutor,
  kind: SearchKind,
  q: ParsedQuery,
  filters?: SetFilters,
): Promise<number> {
  const table = {
    artist: [artists, artistQuery(q)],
    set: [djSets, setQuery(q, filters)],
    track: [tracks, trackQuery(q)],
    festival: [festivals, festivalQuery(q)],
    event: [events, eventQuery(q)],
    venue: [venues, venueQuery(q)],
  } as const;
  const [from, k] = table[kind];
  const rows = await db
    .select({ one: sql<number>`1` })
    .from(from as typeof artists)
    .where(k.where)
    .limit(COUNT_CAP + 1);
  return rows.length;
}

/* ---------- Hits (display data, only stored facts) ---------- */

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function hitsFor(db: DbExecutor, kind: SearchKind, ids: string[]): Promise<SearchHit[]> {
  if (ids.length === 0) return [];

  switch (kind) {
    case "artist": {
      const rows = await db
        .select({
          id: artists.id,
          slug: artists.slug,
          name: artists.name,
          sets: sql<number>`(SELECT COUNT(*) FROM dj_set_artists dsa JOIN dj_sets s ON s.id = dsa.dj_set_id
            WHERE dsa.artist_id = "artists"."id" AND s.visibility = 'published')`.mapWith(Number),
        })
        .from(artists)
        .where(inArray(artists.id, ids));
      const byId = new Map(rows.map((r) => [r.id, r]));
      return ids.flatMap((id) => {
        const r = byId.get(id);
        return r
          ? [
              {
                kind,
                href: `/artists/${r.slug}`,
                title: r.name,
                subtitle: r.sets > 0 ? plural(r.sets, "DJ set") : "Tracks in DJ sets",
              },
            ]
          : [];
      });
    }
    case "set": {
      const summaries = await summarizeSets(db, ids);
      return summaries.map((set) => ({
        kind,
        href: `/sets/${set.slug}`,
        title: set.displayTitle,
        subtitle: [set.artistNames.join(", "), set.eventLabel].filter(Boolean).join(" at ") || null,
        set,
      }));
    }
    case "track": {
      const rows = await db
        .select({
          id: tracks.id,
          slug: tracks.slug,
          title: tracks.title,
          version: tracks.version,
          artists: sql<string | null>`(SELECT string_agg(a.name, ', ' ORDER BY ta.position)
            FROM track_artists ta JOIN artists a ON a.id = ta.artist_id
            WHERE ta.track_id = "tracks"."id" AND ta.role = 'main')`,
          sets: sql<number>`(SELECT COUNT(DISTINCT te.dj_set_id) FROM tracklist_entries te
            JOIN dj_sets s ON s.id = te.dj_set_id
            WHERE te.track_id = "tracks"."id" AND te.identification = 'identified'
              AND s.visibility = 'published')`.mapWith(Number),
        })
        .from(tracks)
        .where(inArray(tracks.id, ids));
      const byId = new Map(rows.map((r) => [r.id, r]));
      return ids.flatMap((id) => {
        const r = byId.get(id);
        if (!r) return [];
        return [
          {
            kind,
            href: `/tracks/${r.slug}`,
            title: [r.artists, r.version ? `${r.title} (${r.version})` : r.title]
              .filter(Boolean)
              .join(" – "),
            subtitle: `Verified track · played in ${plural(r.sets, "set")}`,
          },
        ];
      });
    }
    case "festival": {
      const rows = await db
        .select({
          id: festivals.id,
          slug: festivals.slug,
          name: festivals.name,
          years: sql<string | null>`(SELECT string_agg(DISTINCT fe.year::text, ', ')
            FROM festival_editions fe WHERE fe.festival_id = "festivals"."id"
            AND fe.visibility = 'published')`,
        })
        .from(festivals)
        .where(inArray(festivals.id, ids));
      const byId = new Map(rows.map((r) => [r.id, r]));
      return ids.flatMap((id) => {
        const r = byId.get(id);
        return r
          ? [
              {
                kind,
                href: `/festivals/${r.slug}`,
                title: r.name,
                subtitle: r.years ? `Editions: ${r.years}` : null,
              },
            ]
          : [];
      });
    }
    case "event": {
      const rows = await db
        .select({
          id: events.id,
          slug: events.slug,
          name: events.name,
          startsOn: events.startsOn,
          venue: venues.name,
          city: venues.city,
        })
        .from(events)
        .leftJoin(venues, eq(venues.id, events.venueId))
        .where(inArray(events.id, ids));
      const byId = new Map(rows.map((r) => [r.id, r]));
      return ids.flatMap((id) => {
        const r = byId.get(id);
        return r
          ? [
              {
                kind,
                href: `/events/${r.slug}`,
                title: r.name,
                subtitle:
                  [r.startsOn, [r.venue, r.city].filter(Boolean).join(", ")]
                    .filter(Boolean)
                    .join(" · ") || null,
              },
            ]
          : [];
      });
    }
    case "venue": {
      const rows = await db
        .select({
          id: venues.id,
          slug: venues.slug,
          name: venues.name,
          city: venues.city,
          countryCode: venues.countryCode,
        })
        .from(venues)
        .where(inArray(venues.id, ids));
      const byId = new Map(rows.map((r) => [r.id, r]));
      return ids.flatMap((id) => {
        const r = byId.get(id);
        return r
          ? [
              {
                kind,
                href: `/venues/${r.slug}`,
                title: r.name,
                subtitle: [r.city, r.countryCode].filter(Boolean).join(", ") || null,
              },
            ]
          : [];
      });
    }
  }
}

/* ---------- Public API ---------- */

export type GroupedResults = {
  groups: { kind: SearchKind; total: number; hits: SearchHit[] }[];
};

export type PagedResults = {
  kind: SearchKind;
  page: number;
  total: number;
  hasMore: boolean;
  hits: SearchHit[];
};

async function withTimeout<T>(db: DbExecutor, run: (tx: DbExecutor) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SET LOCAL statement_timeout = ${SEARCH_TIMEOUT_MS}`));
    return run(tx);
  });
}

/** "All" view: the best few results of every kind, with capped totals. */
export async function searchGrouped(
  db: DbExecutor,
  q: ParsedQuery,
  limit = GROUP_LIMIT,
): Promise<GroupedResults> {
  return withTimeout(db, async (tx) => {
    const groups = [];
    for (const kind of SEARCH_KINDS) {
      const ids = await findIds(tx, kind, q, { offset: 0, limit });
      if (ids.length === 0) continue;
      const total = ids.length < limit ? ids.length : await countMatches(tx, kind, q);
      groups.push({ kind, total, hits: await hitsFor(tx, kind, ids) });
    }
    return { groups };
  });
}

/** One kind, paged. Set results can be filtered and sorted. */
export async function searchKind(
  db: DbExecutor,
  q: ParsedQuery,
  kind: SearchKind,
  page: number,
  filters?: SetFilters,
): Promise<PagedResults> {
  return withTimeout(db, async (tx) => {
    const setFilters = kind === "set" ? filters : undefined;
    const ids = await findIds(tx, kind, q, {
      offset: (page - 1) * PAGE_SIZE,
      limit: PAGE_SIZE + 1,
      filters: setFilters,
    });
    const hasMore = ids.length > PAGE_SIZE;
    const pageIds = ids.slice(0, PAGE_SIZE);
    return {
      kind,
      page,
      hasMore,
      total: await countMatches(tx, kind, q, setFilters),
      hits: await hitsFor(tx, kind, pageIds),
    };
  });
}

/** Years that published sets matching the query were played in — for the year filter. */
export async function setYearsFor(db: DbExecutor, q: ParsedQuery): Promise<number[]> {
  return withTimeout(db, async (tx) => {
    const k = setQuery(q);
    const rows = await tx
      .selectDistinct({
        year: sql<number>`EXTRACT(YEAR FROM ${djSets.performedOn})::int`.mapWith(Number),
      })
      .from(djSets)
      .where(and(k.where, isNotNull(djSets.performedOn)))
      .orderBy(desc(sql`1`))
      .limit(50);
    return rows.map((r) => r.year);
  });
}
