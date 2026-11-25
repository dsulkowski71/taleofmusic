import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { collectionOf, kindOf } from "@/features/admin/collections";
import { entityConfig } from "@/features/admin/entity-config";
import { AliasEditor } from "@/features/catalog-admin/components/alias-editor";
import { AuditList } from "@/features/catalog-admin/components/audit-list";
import { EntityEditForm } from "@/features/catalog-admin/components/entity-edit-form";
import { listAudit } from "@/server/admin/audit";
import { requireAdmin } from "@/server/admin/require-admin";
import { getEntityDetail } from "@/server/catalog/editing";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ collection: string; id: string }> };

/** "edition:<id>:<name>" facts become links; other facts are plain text. */
function Fact({ fact }: { fact: string }) {
  const match = fact.match(/^(edition|festival):([0-9a-f-]{36}):(.+)$/);
  if (!match) return <>{fact}</>;
  const [, kind, id, name] = match;
  return (
    <Link
      href={`/admin/${kind === "edition" ? "editions" : "festivals"}/${id}` as Route}
      className="text-primary underline"
    >
      {name}
    </Link>
  );
}

export default async function EntityPage({ params }: Props) {
  await requireAdmin();
  const { collection, id } = await params;
  const kind = kindOf(collection);
  if (!kind || !isDatabaseConfigured() || !z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const detail = await getEntityDetail(db, kind, id);
  if (!detail) notFound();
  const audit = await listAudit(db, { entityId: id });
  const isPublic = Boolean(detail.publicPath);

  return (
    <>
      <p className="text-sm">
        <Link
          href={`/admin/${collectionOf(kind)}` as Route}
          className="text-muted-foreground hover:text-primary"
        >
          ← {entityConfig[kind].plural}
        </Link>
      </p>
      <PageHeader
        title={detail.title}
        description={
          detail.mergedIntoId
            ? "This record was merged into another one. Its address redirects there."
            : isPublic
              ? detail.indexable
                ? "Public page, shown to search engines."
                : "Public page, hidden from search engines until it has enough published content."
              : "Not public yet: the page appears once it is part of a published set."
        }
      />
      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {detail.publicPath ? (
          <Link
            href={detail.publicPath as Route}
            className="font-semibold text-primary hover:underline"
          >
            Open the public page
          </Link>
        ) : null}
        {detail.facts.map((fact) => (
          <span key={fact} className="text-muted-foreground">
            <Fact fact={fact} />
          </span>
        ))}
      </div>
      {detail.pendingReviews > 0 ? (
        <p className="mt-4 text-sm">
          {detail.pendingReviews} possible{" "}
          {detail.pendingReviews === 1 ? "duplicate" : "duplicates"} waiting —{" "}
          <Link href="/admin/review" className="font-semibold text-primary hover:underline">
            review them
          </Link>
          .
        </p>
      ) : null}

      {!detail.mergedIntoId ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <section
            aria-labelledby="edit-heading"
            className="space-y-4 rounded-lg border border-border bg-card p-6"
          >
            <h2 id="edit-heading" className="text-lg font-bold">
              Details
            </h2>
            <EntityEditForm kind={kind} entityId={id} values={detail.values} />
          </section>
          {kind !== "edition" ? (
            <section
              aria-labelledby="aliases-heading"
              className="space-y-4 rounded-lg border border-border bg-card p-6"
            >
              <h2 id="aliases-heading" className="text-lg font-bold">
                Aliases
              </h2>
              <AliasEditor kind={kind} entityId={id} aliases={detail.aliases} />
            </section>
          ) : null}
        </div>
      ) : null}

      <section aria-labelledby="history-heading" className="mt-10">
        <h2 id="history-heading" className="text-lg font-bold">
          Change history
        </h2>
        <AuditList rows={audit.rows} />
      </section>
    </>
  );
}
