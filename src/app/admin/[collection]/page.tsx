import { Database } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { kindOf } from "@/features/admin/collections";
import {
  ENTITY_STATUS_FILTERS,
  entityConfig,
  type EntityStatusFilter,
} from "@/features/admin/entity-config";
import {
  AdminPagination,
  AdminSearchForm,
} from "@/features/catalog-admin/components/admin-list-controls";
import { requireAdmin } from "@/server/admin/require-admin";
import { listEntities } from "@/server/catalog/editing";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ collection: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

const statusLabels: Record<EntityStatusFilter, string> = {
  all: "All",
  public: "Public",
  draft: "Not public",
  merged: "Merged duplicates",
};

function statusOf(row: { visibility: string; indexable: boolean; mergedIntoId: string | null }) {
  if (row.mergedIntoId) return "Merged";
  if (row.visibility !== "published") return "Not public";
  return row.indexable ? "Public, indexed" : "Public, not indexed";
}

export default async function CollectionPage({ params, searchParams }: Props) {
  await requireAdmin();
  const { collection } = await params;
  const kind = kindOf(collection);
  if (!kind || !isDatabaseConfigured()) notFound();
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 100);
  const status = (ENTITY_STATUS_FILTERS as readonly string[]).includes(one(sp.status))
    ? (one(sp.status) as EntityStatusFilter)
    : "all";
  const page = Number(one(sp.page)) || 1;
  const config = entityConfig[kind];
  const { rows, hasMore } = await listEntities(getDb(), kind, { q, status, page });
  const base = `/admin/${collection}`;

  return (
    <>
      <PageHeader
        title={config.plural}
        description="Records are created from sets. Edit names and confirmed details here; merge duplicates in Review."
      />
      <AdminSearchForm
        action={base}
        q={q}
        status={status}
        statuses={ENTITY_STATUS_FILTERS.map((value) => ({ value, label: statusLabels[value] }))}
      />
      {rows.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Database}
          title={
            q || status !== "all" ? "Nothing matches" : `No ${config.plural.toLowerCase()} yet`
          }
          description={
            q || status !== "all"
              ? "Try another name or status."
              : "They appear when sets are saved."
          }
        />
      ) : (
        <table className="mt-6 w-full text-left text-sm">
          <caption className="sr-only">{config.plural}</caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th scope="col" className="py-3 pr-4 font-medium">
                {config.label}
              </th>
              <th scope="col" className="py-3 pr-4 font-medium">
                Details
              </th>
              <th scope="col" className="py-3 font-medium">
                Page
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-border">
                <td className="py-3 pr-4">
                  <Link
                    href={`${base}/${row.id}` as Route}
                    className="font-semibold hover:text-primary"
                  >
                    {row.name}
                  </Link>
                </td>
                <td className="py-3 pr-4 text-muted-foreground">{row.subtitle}</td>
                <td className="py-3 text-muted-foreground">{statusOf(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <AdminPagination
        base={base}
        params={{ q, status: status === "all" ? undefined : status }}
        page={page}
        hasMore={hasMore}
      />
    </>
  );
}
