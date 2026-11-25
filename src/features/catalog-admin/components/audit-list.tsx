import type { Route } from "next";
import Link from "next/link";
import { collectionOf } from "@/features/admin/collections";
import { ENTITY_KINDS, type EntityKind } from "@/features/admin/entity-config";
import type { adminAuditLog } from "@/server/db/schema";

const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

function entityHref(kind: string, id: string | null): Route | null {
  if (!id) return null;
  if ((ENTITY_KINDS as readonly string[]).includes(kind))
    return `/admin/${collectionOf(kind as EntityKind)}/${id}` as Route;
  if (kind === "set") return `/admin/sets/${id}` as Route;
  return null;
}

export function AuditList({
  rows,
  showEntity = false,
}: {
  rows: (typeof adminAuditLog.$inferSelect)[];
  showEntity?: boolean;
}) {
  if (rows.length === 0)
    return <p className="mt-3 text-sm text-muted-foreground">No recorded changes yet.</p>;
  return (
    <ol
      aria-label="Audit log"
      className="mt-3 divide-y divide-border border-y border-border text-sm"
    >
      {rows.map((row) => {
        const href = showEntity ? entityHref(row.entityKind, row.entityId) : null;
        return (
          <li key={row.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
            <span className="min-w-0">
              <span className="block">{row.summary}</span>
              <span className="text-xs text-muted-foreground">
                {row.action} · {row.actorName} ({row.actorRole})
                {href ? (
                  <>
                    {" · "}
                    <Link href={href} className="underline">
                      open record
                    </Link>
                  </>
                ) : null}
              </span>
            </span>
            <time
              dateTime={row.createdAt.toISOString()}
              className="tabular shrink-0 text-xs text-muted-foreground"
            >
              {dateTime.format(row.createdAt)} UTC
            </time>
          </li>
        );
      })}
    </ol>
  );
}
