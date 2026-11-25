import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { AliasEditor } from "@/features/catalog-admin/components/alias-editor";
import { getArtistForAdmin } from "@/server/catalog/artists";
import { getDb } from "@/server/db/client";

type Props = { params: Promise<{ id: string }> };

export default async function AdminArtistPage({ params }: Props) {
  if (!isDatabaseConfigured()) {
    return (
      <ErrorState
        asPageTitle
        title="The database isn't connected"
        description="Set DATABASE_URL on the server to manage artists."
      />
    );
  }

  const { id } = await params;
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) notFound();
  const artist = await getArtistForAdmin(getDb(), parsedId.data);
  if (!artist) notFound();
  const isPublic = artist.visibility === "published" && !artist.mergedIntoId;

  return (
    <>
      <PageHeader
        title={artist.name}
        description={
          artist.mergedIntoId
            ? "This artist was merged into another record. Its address redirects there."
            : isPublic
              ? artist.indexable
                ? "Public page, shown to search engines."
                : "Public page, hidden from search engines until it has an indexed set or enough verified track plays."
              : "Not public yet: the page appears once the artist is in a published set or a verified track."
        }
      />

      {isPublic ? (
        <p className="mt-6 text-sm">
          <Link
            href={`/artists/${artist.slug}` as Route}
            className="font-semibold text-primary hover:underline"
          >
            Open the public page
          </Link>
        </p>
      ) : null}

      {artist.pendingReviews > 0 ? (
        <p className="mt-4 text-sm">
          {artist.pendingReviews} possible {artist.pendingReviews === 1 ? "duplicate" : "duplicates"}{" "}
          waiting —{" "}
          <Link href="/admin/review" className="font-semibold text-primary hover:underline">
            review them
          </Link>
          .
        </p>
      ) : null}

      {!artist.mergedIntoId ? (
        <section
          aria-labelledby="aliases-heading"
          className="mt-8 space-y-4 rounded-lg border border-border bg-card p-6"
        >
          <h2 id="aliases-heading" className="text-lg font-bold">
            Aliases
          </h2>
          <AliasEditor artistId={artist.id} aliases={artist.aliases} />
        </section>
      ) : null}
    </>
  );
}
