import { Users } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { listArtistsForAdmin } from "@/server/catalog/artists";
import { getDb } from "@/server/db/client";

function statusOf(artist: { visibility: string; indexable: boolean; mergedIntoId: string | null }) {
  if (artist.mergedIntoId) return "Merged";
  if (artist.visibility !== "published") return "Not public yet";
  return artist.indexable ? "Public, indexed" : "Public, not indexed";
}

export default async function AdminArtistsPage() {
  if (!isDatabaseConfigured()) {
    return (
      <ErrorState
        asPageTitle
        title="The database isn't connected"
        description="Set DATABASE_URL on the server to manage artists."
      />
    );
  }

  const artists = await listArtistsForAdmin(getDb());

  return (
    <>
      <PageHeader
        title="Artists"
        description="Artists are created from set performers and verified tracks. A page goes public once the artist is in a published set."
      />
      {artists.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Users}
          title="No artists yet"
          description="Save a set with performers and they appear here."
        />
      ) : (
        <table className="mt-8 w-full text-left text-sm">
          <caption className="sr-only">Artists</caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th scope="col" className="py-3 pr-4 font-medium">
                Artist
              </th>
              <th scope="col" className="py-3 font-medium">
                Page
              </th>
            </tr>
          </thead>
          <tbody>
            {artists.map((artist) => (
              <tr key={artist.id} className="border-b border-border">
                <td className="py-3 pr-4">
                  <Link
                    href={`/admin/artists/${artist.id}` as Route}
                    className="font-semibold hover:text-primary"
                  >
                    {artist.name}
                  </Link>
                </td>
                <td className="py-3 text-muted-foreground">{statusOf(artist)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
