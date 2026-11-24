import { Disc3, Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { isDatabaseConfigured } from "@/config/env.server";
import { getDb } from "@/server/db/client";
import { listSets } from "@/server/sets/set-service";

const statusLabels: Record<string, string> = {
  draft: "Draft",
  published: "Published",
  unlisted: "Unlisted",
  removed: "Removed",
};

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Warsaw",
});

export default async function AdminSetsPage() {
  if (!isDatabaseConfigured()) {
    return (
      <ErrorState
        asPageTitle
        title="The database isn't connected"
        description="Set DATABASE_URL on the server to start adding sets."
      />
    );
  }

  const sets = await listSets(getDb());

  return (
    <>
      <PageHeader
        title="DJ sets"
        description="Drafts and published sets. Tracklists stay proposals until tracks are confirmed."
        actions={
          <Button asChild>
            <Link href="/admin/sets/new">
              <Plus aria-hidden="true" /> Add a set
            </Link>
          </Button>
        }
      />

      {sets.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Disc3}
          title="No sets yet"
          description="Paste a YouTube, SoundCloud or Mixcloud link to add the first one."
        />
      ) : (
        <table className="mt-8 w-full text-left text-sm">
          <caption className="sr-only">DJ sets</caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th scope="col" className="py-3 pr-4 font-medium">
                Set
              </th>
              <th scope="col" className="py-3 pr-4 font-medium">
                Status
              </th>
              <th scope="col" className="py-3 pr-4 text-right font-medium">
                Tracks
              </th>
              <th scope="col" className="hidden py-3 font-medium sm:table-cell">
                Updated
              </th>
            </tr>
          </thead>
          <tbody>
            {sets.map((set) => (
              <tr key={set.id} className="border-b border-border">
                <td className="py-3 pr-4">
                  <Link
                    href={`/admin/sets/${set.id}` as Route}
                    className="font-semibold hover:text-primary"
                  >
                    {set.displayTitle}
                  </Link>
                </td>
                <td className="py-3 pr-4">
                  <span
                    className={
                      set.visibility === "published" ? "text-primary" : "text-muted-foreground"
                    }
                  >
                    {statusLabels[set.visibility] ?? set.visibility}
                  </span>
                </td>
                <td className="tabular py-3 pr-4 text-right">{set.entryCount}</td>
                <td className="hidden py-3 text-muted-foreground sm:table-cell">
                  {dateFormatter.format(set.updatedAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
