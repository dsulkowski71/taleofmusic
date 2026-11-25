import { PageHeader } from "@/components/layout/page-header";
import {
  AdminPagination,
  AdminSearchForm,
} from "@/features/catalog-admin/components/admin-list-controls";
import { AuditList } from "@/features/catalog-admin/components/audit-list";
import { listAudit } from "@/server/admin/audit";
import { requireAdmin } from "@/server/admin/require-admin";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const KINDS = [
  "",
  "set",
  "artist",
  "track",
  "festival",
  "edition",
  "event",
  "venue",
  "member",
  "report",
];

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function AuditPage({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 100);
  const kind = KINDS.includes(one(sp.status)) ? one(sp.status) : "";
  const page = Number(one(sp.page)) || 1;
  const result = await listAudit(getDb(), { q: q || undefined, kind: kind || undefined, page });
  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every editorial decision: who, what, when, before and after. Entries can't be changed or deleted."
      />
      <AdminSearchForm
        action="/admin/audit"
        q={q}
        status={kind}
        statusLabel="Record type"
        statuses={KINDS.map((value) => ({
          value,
          label: value ? value[0]?.toUpperCase() + value.slice(1) : "All records",
        }))}
      />
      <AuditList rows={result.rows} showEntity />
      <AdminPagination
        base="/admin/audit"
        params={{ q, status: kind || undefined }}
        page={result.page}
        hasMore={result.hasMore}
      />
    </>
  );
}
