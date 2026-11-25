import type { Route } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Search + status filter (plain GET form, works without JavaScript). */
export function AdminSearchForm({
  action,
  q,
  status,
  statuses,
  statusLabel = "Status",
  statusName = "status",
}: {
  action: string;
  q: string;
  status?: string;
  statuses?: { value: string; label: string }[];
  statusLabel?: string;
  statusName?: string;
}) {
  return (
    <form
      method="get"
      action={action}
      role="search"
      className="mt-6 flex flex-wrap items-end gap-3"
    >
      <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm font-semibold">
        Search
        <Input name="q" defaultValue={q} maxLength={100} placeholder="Name or alias" />
      </label>
      {statuses ? (
        <label className="flex flex-col gap-1 text-sm font-semibold">
          {statusLabel}
          <select
            name={statusName}
            defaultValue={status}
            className="h-10 rounded-md border border-input bg-card px-3 text-sm"
          >
            {statuses.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <Button type="submit" variant="outline">
        Apply
      </Button>
    </form>
  );
}

/** Previous / next links keeping the other parameters. */
export function AdminPagination({
  base,
  params,
  page,
  hasMore,
}: {
  base: string;
  params: Record<string, string | undefined>;
  page: number;
  hasMore: boolean;
}) {
  const href = (p: number) => {
    const query = new URLSearchParams(
      Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])),
    );
    if (p > 1) query.set("page", String(p));
    const text = query.toString();
    return `${base}${text ? `?${text}` : ""}` as Route;
  };
  if (page === 1 && !hasMore) return null;
  return (
    <nav aria-label="Pages" className="mt-6 flex items-center gap-3 text-sm">
      {page > 1 ? (
        <Button asChild variant="outline" size="sm">
          <Link href={href(page - 1)}>Previous page</Link>
        </Button>
      ) : null}
      <span className="text-muted-foreground">Page {page}</span>
      {hasMore ? (
        <Button asChild variant="outline" size="sm">
          <Link href={href(page + 1)}>Next page</Link>
        </Button>
      ) : null}
    </nav>
  );
}
