import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { djSets } from "./dj-sets";
import { sourcePlatform } from "./enums";

/**
 * Finding new sets automatically: channels and profiles we watch (festivals, labels, DJs) on
 * YouTube, SoundCloud and Mixcloud, and the uploads found there. An upload becomes a set only
 * when it has a tracklist; everything else waits and is checked again a few times.
 */
export const watchSources = pgTable(
  "watch_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    platform: sourcePlatform("platform").notNull(),
    /** YouTube channel id (UC…), SoundCloud or Mixcloud username. */
    handle: varchar("handle", { length: 200 }).notNull(),
    label: varchar("label", { length: 200 }).notNull(),
    /** festival · club · series (event series) · radio_show · radio_station · label · dj · other */
    kind: varchar("kind", { length: 20 }).notNull().default("other"),
    /** Sets with a good tracklist from this source are published without a review. */
    autoPublish: boolean("auto_publish").notNull().default(false),
    active: boolean("active").notNull().default(true),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("watch_sources_platform_handle").on(t.platform, t.handle)],
);

/** new → draft / published (a set was made) · waiting (no tracklist yet) · skipped (not a set). */
export const foundSets = pgTable(
  "found_sets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id").references(() => watchSources.id, { onDelete: "set null" }),
    platform: sourcePlatform("platform").notNull(),
    externalId: varchar("external_id", { length: 300 }).notNull(),
    url: text("url").notNull(),
    title: varchar("title", { length: 500 }),
    status: varchar("status", { length: 20 }).notNull().default("new"),
    reason: text("reason"),
    tracks: integer("tracks").notNull().default(0),
    namedTracks: integer("named_tracks").notNull().default(0),
    checks: integer("checks").notNull().default(0),
    djSetId: uuid("dj_set_id").references(() => djSets.id, { onDelete: "set null" }),
    foundAt: timestamp("found_at", { withTimezone: true }).notNull().defaultNow(),
    /** First read a day after upload: people often post the tracklist in the comments. */
    readAfter: timestamp("read_after", { withTimezone: true }).notNull().defaultNow(),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
  },
  (t) => [
    unique("found_sets_platform_external").on(t.platform, t.externalId),
    index("found_sets_status_idx").on(t.status, t.checkedAt),
  ],
);
