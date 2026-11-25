import { pgEnum } from "drizzle-orm/pg-core";

/** Every canonical record type in the portal. Used by the entity registry. */
export const entityKind = pgEnum("entity_kind", [
  "artist",
  "track",
  "festival",
  "festival_edition",
  "event",
  "venue",
  "dj_set",
]);

/**
 * Public visibility — separate from existence (a row exists) and from indexability.
 * draft: work in progress, never public · published: public page
 * unlisted: reachable by URL, hidden from lists · removed: kept for history, returns 410/404
 */
export const visibility = pgEnum("visibility", ["draft", "published", "unlisted", "removed"]);

/** Kinds of alternative names stored for an entity. */
export const aliasType = pgEnum("alias_type", [
  "alternate_name",
  "former_name",
  "abbreviation",
  "misspelling",
  "source_title",
]);

/** Review state of a possible duplicate. Nothing is merged without an accepted review. */
export const matchStatus = pgEnum("match_status", ["pending", "accepted", "rejected"]);

/** Supported audio/video platforms for DJ set sources. */
export const sourcePlatform = pgEnum("source_platform", ["youtube", "soundcloud", "mixcloud"]);

/** How a tracklist entry is identified. */
export const identificationStatus = pgEnum("identification_status", [
  "identified",
  "proposed",
  "unidentified",
]);

/** Completeness of a set's tracklist. */
export const tracklistStatus = pgEnum("tracklist_status", ["none", "partial", "complete"]);

export const trackArtistRole = pgEnum("track_artist_role", ["main", "featured", "remixer"]);

export const setArtistRole = pgEnum("set_artist_role", ["performer", "b2b", "guest"]);

/** How a DJ played a track in the set (see features/dj-sets/play-styles.ts). */
export const playStyle = pgEnum("play_style", [
  "standard",
  "mashup",
  "edit",
  "remix",
  "bootleg",
  "acapella",
  "instrumental",
]);
