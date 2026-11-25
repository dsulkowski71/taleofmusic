import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { setPlatforms, type SetPlatformId } from "@/features/dj-sets/platforms";
import { PublishControls } from "@/features/set-editor/components/publish-controls";
import { RemoveSet } from "@/features/catalog-admin/components/remove-set";
import { SetEditor } from "@/features/set-editor/components/set-editor";
import { SlugForm } from "@/features/set-editor/components/slug-form";
import { getDb } from "@/server/db/client";
import { computeSetIndexability } from "@/server/sets/public-sets";
import { getSetForEditor } from "@/server/sets/set-service";

type Props = { params: Promise<{ id: string }> };

export default async function AdminEditSetPage({ params }: Props) {
  if (!isDatabaseConfigured()) {
    return (
      <ErrorState
        asPageTitle
        title="The database isn't connected"
        description="Set DATABASE_URL on the server to edit sets."
      />
    );
  }

  const { id } = await params;
  const parsedId = z.uuid().safeParse(id);
  if (!parsedId.success) notFound();
  const db = getDb();
  const set = await getSetForEditor(db, parsedId.data);
  if (!set) notFound();
  const indexing = await computeSetIndexability(db, set.id);
  const isPublic = set.visibility === "published" || set.visibility === "unlisted";

  return (
    <>
      <PageHeader
        title={set.form.displayTitle}
        description={
          <>
            Status: <strong>{set.visibility === "published" ? "Published" : "Draft"}</strong>.
            Tracklist rows stay proposals until tracks are confirmed.
          </>
        }
        actions={<PublishControls setId={set.id} isPublished={set.visibility === "published"} />}
      />

      <section
        aria-labelledby="page-heading"
        className="mt-8 space-y-4 rounded-lg border border-border bg-card p-6"
      >
        <h2 id="page-heading" className="text-lg font-bold">
          Public page
        </h2>
        {isPublic ? (
          <p className="text-sm">
            <Link
              href={`/sets/${set.slug}` as Route}
              className="font-semibold text-primary hover:underline"
            >
              Open /sets/{set.slug}
            </Link>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            The page goes live when the set is published.
          </p>
        )}
        <div className="text-sm">
          <p>
            Search engines:{" "}
            <strong>
              {indexing.indexable ? "indexed (in the sitemap)" : "not indexed (noindex)"}
            </strong>
          </p>
          {!indexing.indexable ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
              {indexing.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
        </div>
        <SlugForm setId={set.id} slug={set.slug} />
      </section>

      <section aria-labelledby="sources-heading" className="mt-8">
        <h2 id="sources-heading" className="text-lg font-bold">
          Sources
        </h2>
        <ul className="mt-3 space-y-2 text-sm">
          {set.sources.map((source) => (
            <li key={source.url} className="break-all">
              <span className="font-semibold">
                {setPlatforms[source.platform as SetPlatformId]?.name ?? source.platform}:
              </span>{" "}
              <a
                href={source.url}
                rel="noopener noreferrer nofollow"
                target="_blank"
                className="text-primary hover:underline"
              >
                {source.url}
              </a>
              {source.originalTitle ? (
                <span className="block text-muted-foreground">
                  Title on the platform: {source.originalTitle}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <SetEditor setId={set.id} initialValues={set.form} />

      {set.visibility !== "removed" ? (
        <section aria-labelledby="remove-heading" className="mt-16 border-t border-border pt-8">
          <h2 id="remove-heading" className="text-lg font-bold">
            Remove this set
          </h2>
          <p className="mt-2 mb-4 max-w-[65ch] text-sm text-muted-foreground">
            The page disappears from the site and search engines; artists, tracks and events update.
            The record and its history stay in the editor.
          </p>
          <RemoveSet setId={set.id} title={set.form.displayTitle} />
        </section>
      ) : null}
    </>
  );
}
