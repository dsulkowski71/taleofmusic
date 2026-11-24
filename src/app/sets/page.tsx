import { Disc3 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { isDatabaseConfigured } from "@/config/env.server";
import { SetCard } from "@/features/dj-sets/components/set-card";
import { buildMetadata } from "@/lib/seo/metadata";
import { getDb } from "@/server/db/client";
import { hasIndexableSets, listPublishedSets } from "@/server/sets/public-sets";

export const dynamic = "force-dynamic";

const DESCRIPTION =
  "Recorded DJ sets from clubs and festivals, each with its tracklist and where to listen.";

const loadSets = cache(async () => {
  if (!isDatabaseConfigured()) return { sets: [], indexable: false };
  const db = getDb();
  const [sets, indexable] = await Promise.all([listPublishedSets(db), hasIndexableSets(db)]);
  return { sets, indexable };
});

// The list is indexed only once at least one set page is good enough to be indexed.
export async function generateMetadata(): Promise<Metadata> {
  const { indexable } = await loadSets();
  return buildMetadata({
    title: "DJ Sets with Tracklists",
    description: DESCRIPTION,
    path: "/sets",
    noIndex: !indexable,
    follow: true,
  });
}

export default async function SetsPage() {
  const { sets } = await loadSets();

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader title="DJ Sets" description={DESCRIPTION} />
      {sets.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Disc3}
          title="No DJ sets published yet"
          description="Sets appear here once they're added and their tracklist is checked. Paste a YouTube, SoundCloud or Mixcloud link to add one."
          action={
            <Button asChild>
              <Link href="/sets/new">Add a DJ set</Link>
            </Button>
          }
        />
      ) : (
        <section aria-label="Latest DJ sets" className="mt-8 max-w-4xl">
          {sets.map((set) => (
            <SetCard key={set.slug} set={set} />
          ))}
        </section>
      )}
    </div>
  );
}
