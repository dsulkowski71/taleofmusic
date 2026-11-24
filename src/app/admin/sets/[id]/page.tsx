import { notFound } from "next/navigation";
import { z } from "zod";
import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { setPlatforms, type SetPlatformId } from "@/features/dj-sets/platforms";
import { PublishControls } from "@/features/set-editor/components/publish-controls";
import { SetEditor } from "@/features/set-editor/components/set-editor";
import { getDb } from "@/server/db/client";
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
  const set = await getSetForEditor(getDb(), parsedId.data);
  if (!set) notFound();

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
    </>
  );
}
