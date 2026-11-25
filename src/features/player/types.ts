import type { SetPlatformId } from "@/features/dj-sets/platforms";

/** One place a set can be played, with the embed the player bar loads. */
export type PlayableSource = {
  platform: SetPlatformId;
  platformName: string;
  /** Page of the set on the platform. */
  url: string;
  /**
   * Official embed, built on the server from validated ids. It starts playing on load,
   * so it is only ever loaded after the visitor presses Play.
   */
  embedUrl: string;
};

/** What the player bar needs to play a set and show what is playing. */
export type PlayableSet = {
  slug: string;
  title: string;
  /** Performers joined for display, e.g. "Armin van Buuren, Ferry Corsten". */
  performers: string;
  /** Only allowed platform thumbnails. */
  thumbnailUrl: string | null;
  sources: PlayableSource[];
};
