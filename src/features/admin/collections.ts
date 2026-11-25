import type { EntityKind } from "@/features/admin/entity-config";

/** URL segment of each catalogue list in the editor: /admin/<collection>. */
export const COLLECTIONS = {
  artists: "artist",
  tracks: "track",
  festivals: "festival",
  editions: "edition",
  events: "event",
  venues: "venue",
} as const satisfies Record<string, EntityKind>;

export type Collection = keyof typeof COLLECTIONS;

export function kindOf(collection: string): EntityKind | null {
  return collection in COLLECTIONS ? COLLECTIONS[collection as Collection] : null;
}

export function collectionOf(kind: EntityKind): Collection {
  return (
    (Object.keys(COLLECTIONS) as Collection[]).find((c) => COLLECTIONS[c] === kind) ?? "artists"
  );
}
