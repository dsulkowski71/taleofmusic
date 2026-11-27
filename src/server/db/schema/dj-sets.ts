import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { artists, events, festivalEditions, stages, tracks, venues } from "./catalog";
import {
  entityId,
  publication,
  publicationCheck,
  slugCheck,
  slugColumn,
  timestamps,
} from "./columns";
import { entityKindColumn, entityKindConstraints } from "./entities";
import {
  identificationStatus,
  playStyle,
  setArtistRole,
  sourcePlatform,
  tracklistStatus,
} from "./enums";

/**
 * One DJ set = one performance. The same performance uploaded to several platforms
 * has one dj_sets row with several set_sources; different performances are separate rows.
 */
export const djSets = pgTable(
  "dj_sets",
  {
    id: entityId(),
    entityKind: entityKindColumn("dj_set"),
    slug: slugColumn(),
    /** Public name, e.g. "Artist – Event". Source titles are kept in set_sources.original_title. */
    displayTitle: varchar("display_title", { length: 300 }).notNull(),
    displayTitleNormalized: varchar("display_title_normalized", { length: 300 }).notNull(),
    /** When the set was let into search engines (gradual opening: the best sets first). */
    indexReleasedAt: timestamp("index_released_at", { withTimezone: true }),
    /** Confirmed performance date only. */
    performedOn: date("performed_on"),
    festivalEditionId: uuid("festival_edition_id").references(() => festivalEditions.id, {
      onDelete: "set null",
    }),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    stageId: uuid("stage_id").references(() => stages.id, { onDelete: "set null" }),
    venueId: uuid("venue_id").references(() => venues.id, { onDelete: "set null" }),
    durationSeconds: integer("duration_seconds"),
    tracklistStatus: tracklistStatus("tracklist_status").notNull().default("none"),
    ...publication,
    publishedAt: timestamp("published_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    ...entityKindConstraints("dj_sets", "dj_set", t),
    unique("dj_sets_slug_unique").on(t.slug),
    slugCheck("dj_sets", t.slug),
    publicationCheck("dj_sets", t),
    check(
      "dj_sets_duration_positive",
      sql`${t.durationSeconds} IS NULL OR ${t.durationSeconds} > 0`,
    ),
    check(
      "dj_sets_published_at_when_published",
      sql`${t.visibility} <> 'published' OR ${t.publishedAt} IS NOT NULL`,
    ),
    index("dj_sets_public_idx").on(t.visibility, t.indexable, t.publishedAt),
    index("dj_sets_title_normalized_idx").on(t.displayTitleNormalized),
    index("dj_sets_festival_edition_idx").on(t.festivalEditionId),
    index("dj_sets_event_idx").on(t.eventId),
  ],
);

/** Who played the set, in billing order (b2b sets have several performers). */
export const djSetArtists = pgTable(
  "dj_set_artists",
  {
    djSetId: uuid("dj_set_id")
      .notNull()
      .references(() => djSets.id, { onDelete: "cascade" }),
    artistId: uuid("artist_id")
      .notNull()
      .references(() => artists.id, { onDelete: "restrict" }),
    role: setArtistRole("role").notNull().default("performer"),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ name: "dj_set_artists_pk", columns: [t.djSetId, t.artistId] }),
    check("dj_set_artists_position_positive", sql`${t.position} >= 0`),
    index("dj_set_artists_artist_idx").on(t.artistId),
  ],
);

/**
 * Where a set can be listened to. A platform item belongs to at most one set,
 * which blocks importing the same upload twice.
 */
export const setSources = pgTable(
  "set_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    djSetId: uuid("dj_set_id")
      .notNull()
      .references(() => djSets.id, { onDelete: "cascade" }),
    platform: sourcePlatform("platform").notNull(),
    /** Platform's own id of the upload (video id, track permalink…). */
    externalId: varchar("external_id", { length: 300 }).notNull(),
    url: text("url").notNull(),
    /** Title exactly as published on the platform. Never used as the public name. */
    originalTitle: text("original_title"),
    originalDescription: text("original_description"),
    /** Thumbnail URL, stored only when the platform allows displaying it. */
    thumbnailUrl: text("thumbnail_url"),
    durationSeconds: integer("duration_seconds"),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    unique("set_sources_platform_external_unique").on(t.platform, t.externalId),
    check("set_sources_url_https", sql`${t.url} ~ '^https://'`),
    check(
      "set_sources_thumbnail_https",
      sql`${t.thumbnailUrl} IS NULL OR ${t.thumbnailUrl} ~ '^https://'`,
    ),
    index("set_sources_dj_set_idx").on(t.djSetId),
  ],
);

/**
 * One line of a tracklist. Raw text is kept as written; `trackId` links a confirmed track.
 * `officiallyConfirmed` can only be set on an identified entry and is never set by votes.
 */
export const tracklistEntries = pgTable(
  "tracklist_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    djSetId: uuid("dj_set_id")
      .notNull()
      .references(() => djSets.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    /** Start time in seconds from the beginning of the set; NULL when unknown. */
    startSeconds: integer("start_seconds"),
    trackId: uuid("track_id").references(() => tracks.id, { onDelete: "set null" }),
    rawArtist: varchar("raw_artist", { length: 300 }),
    rawTitle: varchar("raw_title", { length: 300 }),
    rawVersion: varchar("raw_version", { length: 200 }),
    identification: identificationStatus("identification").notNull().default("unidentified"),
    officiallyConfirmed: boolean("officially_confirmed").notNull().default(false),
    /** How the DJ played it: as released, mashup, DJ edit… (not the track's version). */
    playStyle: playStyle("play_style").notNull().default("standard"),
    /** Played together with the previous row ("w/"). */
    withPrevious: boolean("with_previous").notNull().default(false),
    ...timestamps,
  },
  (t) => [
    unique("tracklist_entries_set_position_unique").on(t.djSetId, t.position),
    check("tracklist_entries_position_positive", sql`${t.position} >= 1`),
    check(
      "tracklist_entries_start_non_negative",
      sql`${t.startSeconds} IS NULL OR ${t.startSeconds} >= 0`,
    ),
    check(
      "tracklist_entries_identified_has_track",
      sql`${t.identification} <> 'identified' OR ${t.trackId} IS NOT NULL`,
    ),
    check(
      "tracklist_entries_confirmed_requires_identified",
      sql`${t.officiallyConfirmed} = false OR ${t.identification} = 'identified'`,
    ),
    index("tracklist_entries_track_idx").on(t.trackId),
    index("tracklist_entries_set_start_idx").on(t.djSetId, t.startSeconds),
  ],
);

/** Genres of a set (up to three, from the list in features/genres). */
export const setGenres = pgTable(
  "set_genres",
  {
    djSetId: uuid("dj_set_id")
      .notNull()
      .references(() => djSets.id, { onDelete: "cascade" }),
    genre: varchar("genre", { length: 40 }).notNull(),
  },
  (t) => [
    primaryKey({ name: "set_genres_pk", columns: [t.djSetId, t.genre] }),
    index("set_genres_genre_idx").on(t.genre),
  ],
);

/**
 * Times listeners mention in the comments under a set's YouTube upload: how many asked what
 * plays there and how many loved it. Counts only — never comments or names. YouTube data:
 * refreshed regularly and deleted after 30 days without a refresh.
 */
export const setMoments = pgTable(
  "set_moments",
  {
    djSetId: uuid("dj_set_id")
      .notNull()
      .references(() => djSets.id, { onDelete: "cascade" }),
    seconds: integer("seconds").notNull(),
    asked: integer("asked").notNull().default(0),
    loved: integer("loved").notNull().default(0),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: "set_moments_pk", columns: [t.djSetId, t.seconds] })],
);
