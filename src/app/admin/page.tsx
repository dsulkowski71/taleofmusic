import type { Route } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { AuditList } from "@/features/catalog-admin/components/audit-list";
import { listAudit } from "@/server/admin/audit";
import { requireAdmin } from "@/server/admin/require-admin";
import { adminDashboardCounts } from "@/server/catalog/editing";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const actor = await requireAdmin();
  if (!isDatabaseConfigured()) {
    return <PageHeader title="Editor" description="Set DATABASE_URL on the server to start." />;
  }
  const db = getDb();
  const [counts, recent] = await Promise.all([
    adminDashboardCounts(db),
    listAudit(db, { page: 1 }),
  ]);
  const tiles: { label: string; value: number; href: Route; hint: string }[] = [
    {
      label: "Suggestions to moderate",
      value: counts.moderation,
      href: "/admin/moderation",
      hint: "Community IDs and corrections",
    },
    {
      label: "Possible duplicates",
      value: counts.reviews,
      href: "/admin/review",
      hint: "Merge or keep separate",
    },
    {
      label: "Open reports",
      value: counts.reports,
      href: "/admin/reports",
      hint: "Copyright and wrong-info notices",
    },
    {
      label: "Draft sets",
      value: counts.drafts,
      href: "/admin/sets?status=draft" as Route,
      hint: "Not published yet",
    },
    {
      label: "Published sets",
      value: counts.published,
      href: "/admin/sets?status=published" as Route,
      hint: "On the site",
    },
  ];
  return (
    <>
      <PageHeader
        title="Editor"
        description={`Signed in as ${actor.name}. What needs attention:`}
      />
      <ul aria-label="Queues" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((tile) => (
          <li key={tile.label}>
            <Link
              href={tile.href}
              className="block rounded-lg border border-border p-5 hover:border-primary"
            >
              <span className="tabular block text-3xl font-bold">{tile.value}</span>
              <span className="mt-1 block font-semibold">{tile.label}</span>
              <span className="block text-sm text-muted-foreground">{tile.hint}</span>
            </Link>
          </li>
        ))}
      </ul>
      <section aria-labelledby="recent-heading" className="mt-12">
        <h2 id="recent-heading" className="text-lg font-bold">
          Recent decisions
        </h2>
        <AuditList rows={recent.rows.slice(0, 10)} showEntity />
        <p className="mt-3 text-sm">
          <Link href="/admin/audit" className="text-primary underline">
            Full audit log
          </Link>
        </p>
      </section>
    </>
  );
}
