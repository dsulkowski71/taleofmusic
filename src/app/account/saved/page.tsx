import { Heart } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { buildMetadata } from "@/lib/seo/metadata";
import { getCurrentUser } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { savedItems } from "@/server/engagement/engagement";

export const dynamic = "force-dynamic";
export const metadata = buildMetadata({
  title: "Saved sets and tracks",
  description: "The sets and tracks you saved.",
  path: "/account/saved",
  noIndex: true,
});

export default async function SavedPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/account/saved" as never);
  const { sets, tracks } = await savedItems(getDb(), user.id);
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <p className="text-sm">
        <Link href="/account" className="text-muted-foreground hover:text-primary">
          ← Your account
        </Link>
      </p>
      <PageHeader title="Saved" description="Sets and tracks you saved with the heart button." />
      {sets.length === 0 && tracks.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Heart}
          title="Nothing saved yet"
          description="Press Save on a set or a track to keep it here. Saves also count towards the charts."
        />
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-2">
          <section aria-labelledby="saved-sets">
            <h2 id="saved-sets" className="text-xl font-bold">
              Sets
            </h2>
            <ul className="mt-3 divide-y divide-border border-y border-border">
              {sets.map((set) => (
                <li key={set.slug} className="py-3">
                  <Link
                    href={`/sets/${set.slug}` as Route}
                    className="font-semibold hover:text-primary"
                  >
                    {set.title}
                  </Link>
                </li>
              ))}
              {sets.length === 0 ? (
                <li className="py-3 text-sm text-muted-foreground">No saved sets.</li>
              ) : null}
            </ul>
          </section>
          <section aria-labelledby="saved-tracks">
            <h2 id="saved-tracks" className="text-xl font-bold">
              Tracks
            </h2>
            <ul className="mt-3 divide-y divide-border border-y border-border">
              {tracks.map((track) => (
                <li key={track.slug} className="py-3">
                  <Link
                    href={`/tracks/${track.slug}` as Route}
                    className="font-semibold hover:text-primary"
                  >
                    {track.version ? `${track.title} (${track.version})` : track.title}
                  </Link>
                </li>
              ))}
              {tracks.length === 0 ? (
                <li className="py-3 text-sm text-muted-foreground">No saved tracks.</li>
              ) : null}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
