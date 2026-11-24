import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type * as schema from "./schema";

/** Database or an open transaction — repository functions accept either. */
export type DbExecutor =
  | NodePgDatabase<typeof schema>
  | Parameters<Parameters<NodePgDatabase<typeof schema>["transaction"]>[0]>[0];

export type EntityKind = (typeof schema.entityKind.enumValues)[number];
export type Visibility = (typeof schema.visibility.enumValues)[number];

export type Entity = typeof schema.entities.$inferSelect;
export type Alias = typeof schema.aliases.$inferSelect;
export type NewAlias = typeof schema.aliases.$inferInsert;
export type MatchCandidate = typeof schema.matchCandidates.$inferSelect;
export type EntityMerge = typeof schema.entityMerges.$inferSelect;

export type Artist = typeof schema.artists.$inferSelect;
export type NewArtist = typeof schema.artists.$inferInsert;
export type Venue = typeof schema.venues.$inferSelect;
export type Festival = typeof schema.festivals.$inferSelect;
export type FestivalEdition = typeof schema.festivalEditions.$inferSelect;
export type EventRecord = typeof schema.events.$inferSelect;
export type Stage = typeof schema.stages.$inferSelect;
export type Track = typeof schema.tracks.$inferSelect;

export type DjSet = typeof schema.djSets.$inferSelect;
export type NewDjSet = typeof schema.djSets.$inferInsert;
export type SetSource = typeof schema.setSources.$inferSelect;
export type TracklistEntry = typeof schema.tracklistEntries.$inferSelect;
