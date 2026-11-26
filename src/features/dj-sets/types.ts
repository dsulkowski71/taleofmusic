import type { SetPlatformId } from "@/features/dj-sets/platforms";
import type { PlayableSet } from "@/features/player/types";

/**
 * What a list or card needs to show a published DJ set.
 * Optional fields are shown only when confirmed — never guessed or filled in.
 */
export type DjSetSummary = {
  slug: string;
  /** Public name, e.g. "Artist – Event Venue". Never the raw source title. */
  displayTitle: string;
  artistNames: string[];
  /** Genre slugs (features/genres). */
  genres?: string[];
  /** Confirmed event or venue label. */
  eventLabel?: string;
  /** Confirmed performance date (YYYY-MM-DD). */
  performedOn?: string;
  sources: SetPlatformId[];
  trackCount: number;
  /** Tracks still marked as ID (unidentified). */
  unidentifiedCount: number;
  /** Tracks checked by an editor (or confirmed); the rest are proposals. */
  verifiedCount?: number;
  /** For the Play button and the player bar; absent when no source can be embedded. */
  playable?: PlayableSet;
};
