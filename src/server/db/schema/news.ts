import {
  customType,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { timestamps } from "./columns";

/**
 * News articles written by the editors: festival line-ups, new sets, releases. A draft is seen
 * only in the editor panel; a published article has its page under /news.
 */
export const newsArticles = pgTable(
  "news_articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: varchar("slug", { length: 200 }).notNull().unique(),
    title: varchar("title", { length: 200 }).notNull(),
    /** One or two sentences under the title, in lists and for search engines. */
    lead: text("lead").notNull(),
    /** Plain text with a few marks: ## heading, - list item, **bold**, [text](link). */
    body: text("body").notNull(),
    coverImageUrl: text("cover_image_url"),
    coverAlt: varchar("cover_alt", { length: 200 }),
    /** draft · published */
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    authorName: varchar("author_name", { length: 80 }).notNull().default("TALEOFMUSIC"),
    ...timestamps,
  },
  (t) => [index("news_articles_status_published_idx").on(t.status, t.publishedAt)],
);

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

/**
 * Pictures uploaded in the editor panel (news covers and pictures in articles), kept in the
 * database so they survive new releases and a move to another server. Served from /media/….
 */
export const mediaFiles = pgTable("media_files", {
  id: uuid("id").primaryKey().defaultRandom(),
  mime: varchar("mime", { length: 40 }).notNull(),
  size: integer("size").notNull(),
  data: bytea("data").notNull(),
  name: varchar("name", { length: 200 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
