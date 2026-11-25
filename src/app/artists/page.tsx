import { Users } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { cache } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { isDatabaseConfigured } from "@/config/env.server";
import { buildMetadata } from "@/lib/seo/metadata";
import { listIndexableArtists, listPublicArtists } from "@/server/catalog/artists";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const DESCRIPTION = "DJs and producers, with every set they played and every track linked to them.";

const loadArtists = cache(async () => {
  if (!isDatabaseConfigured()) return { artists: [], indexable: false };
  const db = getDb();
  const [artists, indexable] = await Promise.all([
    listPublicArtists(db),
    listIndexableArtists(db).then((list) => list.length > 0),
  ]);
  return { artists, indexable };
});

// Indexed only once at least one artist page is good enough to be indexed.
export async function generateMetadata(): Promise<Metadata> {
  const { indexable } = await loadArtists();
  return buildMetadata({
    title: "DJs and Producers",
    description: DESCRIPTION,
    path: "/artists",
    noIndex: !indexable,
    follow: true,
  });
}

export default async function ArtistsPage() {
  const { artists } = await loadArtists();

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader title="Artists" description={DESCRIPTION} />
      {artists.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Users}
          title="No artists yet"
          description="Artist pages are created from published DJ sets and their tracklists. Adding a set is the fastest way to get an artist listed."
          action={
            <Button asChild>
              <Link href="/sets/new">Add a DJ set</Link>
            </Button>
          }
        />
      ) : (
        <ul aria-label="Artists" className="mt-8 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {artists.map((artist) => (
            <li
              key={artist.slug}
              className="flex items-baseline justify-between gap-4 border-b border-border py-3"
            >
              <Link
                href={`/artists/${artist.slug}` as Route}
                className="font-semibold hover:text-primary"
              >
                {artist.name}
              </Link>
              <span className="tabular shrink-0 text-sm text-muted-foreground">
                {artist.sets} {artist.sets === 1 ? "set" : "sets"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
