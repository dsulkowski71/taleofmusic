import {
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { tracks } from "./catalog";
import { users } from "./community";
import { djSets } from "./dj-sets";

/**
 * Plays (page views) and likes. Views are counted without cookies and without storing IP
 * addresses: a visitor is recognised for one day by a hash made with a random daily salt, and
 * both the salt and the hashes are deleted after two days. Only the daily totals stay.
 */

/** Views of a set page per day (UTC). */
export const setDailyViews = pgTable(
  "set_daily_views",
  {
    djSetId: uuid("dj_set_id")
      .notNull()
      .references(() => djSets.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    views: integer("views").notNull().default(0),
  },
  (t) => [
    primaryKey({ name: "set_daily_views_pk", columns: [t.djSetId, t.day] }),
    index("set_daily_views_day_idx").on(t.day),
  ],
);

/** Random salt of one day. Deleted after two days, which makes old hashes meaningless. */
export const viewSalts = pgTable("view_salts", {
  day: date("day").primaryKey(),
  salt: varchar("salt", { length: 64 }).notNull(),
});

/** "This visitor already viewed this set today": sha256(salt, set, address, browser). */
export const viewSeen = pgTable(
  "view_seen",
  {
    hash: varchar("hash", { length: 64 }).primaryKey(),
    day: date("day").notNull(),
  },
  (t) => [index("view_seen_day_idx").on(t.day)],
);

/** A member's like of a set (also their saved list). */
export const setLikes = pgTable(
  "set_likes",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    djSetId: uuid("dj_set_id")
      .notNull()
      .references(() => djSets.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "set_likes_pk", columns: [t.userId, t.djSetId] }),
    index("set_likes_set_idx").on(t.djSetId, t.createdAt),
  ],
);

/** A member's like of a track (also their saved list). */
export const trackLikes = pgTable(
  "track_likes",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    trackId: uuid("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "track_likes_pk", columns: [t.userId, t.trackId] }),
    index("track_likes_track_idx").on(t.trackId, t.createdAt),
  ],
);

/**
 * "I want to know this track too" on an unnamed track (ID) of a set: how many visitors asked.
 * Counted once per visitor per day, the same cookie-free way as views (see view_seen).
 */
export const idRequests = pgTable(
  "id_requests",
  {
    djSetId: uuid("dj_set_id")
      .notNull()
      .references(() => djSets.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    asks: integer("asks").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: "id_requests_pk", columns: [t.djSetId, t.position] })],
);

/**
 * Listens to a track inside a set (Play at its time, or from a playlist), per day: counted once
 * per visitor per moment per day, cookie-free like views. Feeds "Popular this week".
 */
export const momentPlays = pgTable(
  "moment_plays",
  {
    djSetId: uuid("dj_set_id")
      .notNull()
      .references(() => djSets.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    day: date("day").notNull(),
    plays: integer("plays").notNull().default(0),
  },
  (t) => [primaryKey({ name: "moment_plays_pk", columns: [t.djSetId, t.position, t.day] })],
);
