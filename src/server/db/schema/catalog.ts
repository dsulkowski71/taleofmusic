import { sql } from "drizzle-orm";
import {
  char,
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  entityId,
  publication,
  publicationCheck,
  slugCheck,
  slugColumn,
  timestamps,
} from "./columns";
import { entityKindColumn, entityKindConstraints } from "./entities";
import { trackArtistRole } from "./enums";

/**
 * Catalogue of canonical records. Optional facts (country, dates, venue…) stay NULL
 * until confirmed — the schema never requires a value that would have to be guessed.
 */

const countryCheck = (tableName: string, column: Parameters<typeof slugCheck>[1]) =>
  check(`${tableName}_country_code_format`, sql`${column} IS NULL OR ${column} ~ '^[A-Z]{2}$'`);

export const artists = pgTable(
  "artists",
  {
    id: entityId(),
    entityKind: entityKindColumn("artist"),
    name: varchar("name", { length: 200 }).notNull(),
    nameNormalized: varchar("name_normalized", { length: 200 }).notNull(),
    slug: slugColumn(),
    /** ISO 3166-1 alpha-2, only when confirmed. */
    countryCode: char("country_code", { length: 2 }),
    ...publication,
    ...timestamps,
  },
  (t) => [
    ...entityKindConstraints("artists", "artist", t),
    unique("artists_slug_unique").on(t.slug),
    slugCheck("artists", t.slug),
    countryCheck("artists", t.countryCode),
    publicationCheck("artists", t),
    index("artists_name_normalized_idx").on(t.nameNormalized),
    index("artists_public_idx").on(t.visibility, t.indexable),
  ],
);

export const venues = pgTable(
  "venues",
  {
    id: entityId(),
    entityKind: entityKindColumn("venue"),
    name: varchar("name", { length: 200 }).notNull(),
    nameNormalized: varchar("name_normalized", { length: 200 }).notNull(),
    slug: slugColumn(),
    city: varchar("city", { length: 120 }),
    countryCode: char("country_code", { length: 2 }),
    ...publication,
    ...timestamps,
  },
  (t) => [
    ...entityKindConstraints("venues", "venue", t),
    unique("venues_slug_unique").on(t.slug),
    slugCheck("venues", t.slug),
    countryCheck("venues", t.countryCode),
    publicationCheck("venues", t),
    index("venues_name_normalized_idx").on(t.nameNormalized),
  ],
);

/** A festival brand (e.g. the festival as a whole). Yearly editions are separate entities. */
export const festivals = pgTable(
  "festivals",
  {
    id: entityId(),
    entityKind: entityKindColumn("festival"),
    name: varchar("name", { length: 200 }).notNull(),
    nameNormalized: varchar("name_normalized", { length: 200 }).notNull(),
    slug: slugColumn(),
    ...publication,
    ...timestamps,
  },
  (t) => [
    ...entityKindConstraints("festivals", "festival", t),
    unique("festivals_slug_unique").on(t.slug),
    slugCheck("festivals", t.slug),
    publicationCheck("festivals", t),
    index("festivals_name_normalized_idx").on(t.nameNormalized),
  ],
);

/**
 * One edition of a festival. A festival may hold several editions in one year
 * (e.g. two weekends or two countries), so editions are identified by their own slug.
 */
export const festivalEditions = pgTable(
  "festival_editions",
  {
    id: entityId(),
    entityKind: entityKindColumn("festival_edition"),
    festivalId: uuid("festival_id")
      .notNull()
      .references(() => festivals.id, { onDelete: "restrict" }),
    year: smallint("year").notNull(),
    /** Distinguishes editions within a year, e.g. "Weekend 2"; NULL when there is one. */
    label: varchar("label", { length: 120 }),
    slug: slugColumn(),
    startsOn: date("starts_on"),
    endsOn: date("ends_on"),
    venueId: uuid("venue_id").references(() => venues.id, { onDelete: "set null" }),
    ...publication,
    ...timestamps,
  },
  (t) => [
    ...entityKindConstraints("festival_editions", "festival_edition", t),
    unique("festival_editions_festival_slug_unique").on(t.festivalId, t.slug),
    slugCheck("festival_editions", t.slug),
    check("festival_editions_year_range", sql`${t.year} BETWEEN 1950 AND 2100`),
    check(
      "festival_editions_dates_order",
      sql`${t.startsOn} IS NULL OR ${t.endsOn} IS NULL OR ${t.endsOn} >= ${t.startsOn}`,
    ),
    publicationCheck("festival_editions", t),
    index("festival_editions_festival_idx").on(t.festivalId, t.year),
  ],
);

/** Club nights, concerts and other one-off events (not festival editions). */
export const events = pgTable(
  "events",
  {
    id: entityId(),
    entityKind: entityKindColumn("event"),
    name: varchar("name", { length: 200 }).notNull(),
    nameNormalized: varchar("name_normalized", { length: 200 }).notNull(),
    slug: slugColumn(),
    startsOn: date("starts_on"),
    venueId: uuid("venue_id").references(() => venues.id, { onDelete: "set null" }),
    ...publication,
    ...timestamps,
  },
  (t) => [
    ...entityKindConstraints("events", "event", t),
    unique("events_slug_unique").on(t.slug),
    slugCheck("events", t.slug),
    publicationCheck("events", t),
    index("events_name_normalized_idx").on(t.nameNormalized),
    index("events_venue_idx").on(t.venueId),
  ],
);

/** A stage at a festival edition or at an event (exactly one of the two). */
export const stages = pgTable(
  "stages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    festivalEditionId: uuid("festival_edition_id").references(() => festivalEditions.id, {
      onDelete: "cascade",
    }),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 160 }).notNull(),
    nameNormalized: varchar("name_normalized", { length: 160 }).notNull(),
    ...timestamps,
  },
  (t) => [
    check(
      "stages_exactly_one_parent",
      sql`(${t.festivalEditionId} IS NULL) <> (${t.eventId} IS NULL)`,
    ),
    unique("stages_edition_name_unique").on(t.festivalEditionId, t.nameNormalized),
    unique("stages_event_name_unique").on(t.eventId, t.nameNormalized),
  ],
);

/** A track (a specific version/mix of a recording). */
export const tracks = pgTable(
  "tracks",
  {
    id: entityId(),
    entityKind: entityKindColumn("track"),
    title: varchar("title", { length: 300 }).notNull(),
    titleNormalized: varchar("title_normalized", { length: 300 }).notNull(),
    /** Version or mix name, e.g. "Extended Mix", "Someone Remix". */
    version: varchar("version", { length: 200 }),
    slug: slugColumn(),
    labelName: varchar("label_name", { length: 200 }),
    releaseYear: smallint("release_year"),
    ...publication,
    ...timestamps,
  },
  (t) => [
    ...entityKindConstraints("tracks", "track", t),
    unique("tracks_slug_unique").on(t.slug),
    slugCheck("tracks", t.slug),
    check(
      "tracks_release_year_range",
      sql`${t.releaseYear} IS NULL OR ${t.releaseYear} BETWEEN 1900 AND 2100`,
    ),
    publicationCheck("tracks", t),
    index("tracks_title_normalized_idx").on(t.titleNormalized),
  ],
);

/** Credits of a track. The same artist may appear in several roles (e.g. main and remixer). */
export const trackArtists = pgTable(
  "track_artists",
  {
    trackId: uuid("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    artistId: uuid("artist_id")
      .notNull()
      .references(() => artists.id, { onDelete: "restrict" }),
    role: trackArtistRole("role").notNull().default("main"),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ name: "track_artists_pk", columns: [t.trackId, t.artistId, t.role] }),
    check("track_artists_position_positive", sql`${t.position} >= 0`),
    index("track_artists_artist_idx").on(t.artistId),
  ],
);
