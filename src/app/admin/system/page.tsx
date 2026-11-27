import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured, serverEnv } from "@/config/env.server";
import { ApplyMigrations } from "@/features/catalog-admin/components/apply-migrations";
import { RebuildTracks } from "@/features/catalog-admin/components/rebuild-tracks";
import { ResetCatalogue } from "@/features/catalog-admin/components/reset-catalogue";
import { getDb } from "@/server/db/client";
import { migrationStatus, type MigrationStatus } from "@/server/maintenance/migrations";

export const dynamic = "force-dynamic";

async function load(): Promise<{ status: MigrationStatus | null; error: string | null }> {
  if (!isDatabaseConfigured()) return { status: null, error: "DATABASE_URL isn't set." };
  try {
    return { status: await migrationStatus(getDb()), error: null };
  } catch (error) {
    // Show the reason (no connection details, no password) so setup problems are visible.
    const message =
      error instanceof Error ? error.message.replace(/postgres(ql)?:\/\/\S+/g, "…") : "";
    return { status: null, error: `Can't reach the database: ${message.slice(0, 300)}` };
  }
}

/** Setup and health of the running site: database schema, search-engine switch, mail. */
export default async function SystemPage() {
  const { status, error } = await load();
  const rows: [string, string][] = [
    ["Database", error ?? "Connected"],
    [
      "Database certificate check",
      serverEnv.DATABASE_SSL_ROOT_CERT ? "On" : "Off (no CA file set)",
    ],
    [
      "Search engines",
      serverEnv.SITE_INDEXABLE ? "Allowed" : "Blocked for the whole site (SITE_INDEXABLE=false)",
    ],
    ["Email", serverEnv.MAIL_TRANSPORT ? `On (${serverEnv.MAIL_TRANSPORT})` : "Off"],
    ["Set import from links", serverEnv.SET_IMPORT_FETCH_ENABLED ? "On" : "Off"],
    ["YouTube API key", serverEnv.YOUTUBE_API_KEY ? "Set" : "Not set"],
    ["Daily maintenance token", serverEnv.MAINTENANCE_TOKEN ? "Set" : "Not set"],
  ];
  return (
    <>
      <PageHeader
        title="System"
        description="Setup checks for this server. Values are never shown."
      />
      <dl className="mt-6 max-w-3xl divide-y divide-border border-y border-border text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-1 py-3 sm:grid-cols-[16rem_1fr]">
            <dt className="font-semibold">{label}</dt>
            <dd className="break-words text-muted-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      <section aria-labelledby="migrations-heading" className="mt-10 max-w-3xl">
        <h2 id="migrations-heading" className="text-xl font-bold">
          Database schema
        </h2>
        {status ? (
          <>
            <p className="mt-2 text-sm">
              {status.applied} migration{status.applied === 1 ? "" : "s"} applied
              {status.lastApplied ? ` (last: ${status.lastApplied})` : ""}.{" "}
              {status.pending.length === 0
                ? "The schema is up to date."
                : `${status.pending.length} waiting: ${status.pending.join(", ")}.`}
            </p>
            {status.pending.length > 0 ? <ApplyMigrations count={status.pending.length} /> : null}
          </>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Connect the database first.</p>
        )}
      </section>
      <section aria-labelledby="tracks-heading" className="mt-10 max-w-3xl">
        <h2 id="tracks-heading" className="text-xl font-bold">
          Track pages and versions
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          New sets do this by themselves. For sets saved earlier: gives every named tracklist row
          its own track page, and every remix or edit its original, so each original&apos;s page
          lists all its versions. Safe to run again.
        </p>
        {status ? <RebuildTracks /> : null}
      </section>
      <section aria-labelledby="reset-heading" className="mt-10 max-w-3xl">
        <h2 id="reset-heading" className="text-xl font-bold">
          Start from an empty database
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Deletes every set, tracklist, track, artist, festival, event, venue, suggestion, account,
          statistic and the audit log. Only the watched channels in Find sets stay, and they are
          checked again on the next run. This cannot be undone.
        </p>
        {status ? <ResetCatalogue /> : null}
      </section>
    </>
  );
}
