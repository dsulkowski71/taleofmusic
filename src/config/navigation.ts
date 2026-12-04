import type { Route } from "next";

export type NavItem = {
  title: string;
  href: Route;
  /** One-line description used on the home page and in empty states. */
  description: string;
};

/** Main sections of the portal, in navigation order. */
export const mainNav = [
  {
    title: "DJ Sets",
    href: "/sets",
    description: "Recorded sets from clubs and festivals, each with its tracklist.",
  },
  {
    title: "Genres",
    href: "/genres",
    description: "Trance, techno, house and more: sets, artists and tracks by genre.",
  },
  {
    title: "Artists",
    href: "/artists",
    description: "DJs and producers, with every set and track they're linked to.",
  },
  {
    title: "Festivals",
    href: "/festivals",
    description: "Festivals and their yearly editions, stage by stage.",
  },
  {
    title: "Radio Shows",
    href: "/shows",
    description: "Radio shows and podcasts, every episode with its tracklist.",
  },
  {
    title: "Tracks",
    href: "/tracks",
    description: "Tracks, versions and the sets they were played in.",
  },
  {
    title: "News",
    href: "/news",
    description: "Electronic music news: line-ups, new sets and releases.",
  },
  {
    title: "ID Hunter",
    href: "/id-hunter",
    description: "Unidentified tracks waiting for someone who knows the ID.",
  },
] as const satisfies readonly NavItem[];
