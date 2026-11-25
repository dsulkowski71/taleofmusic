import type { Route } from "next";
import Link from "next/link";

/** Breadcrumb trail; the last item is the current page. */
export function Breadcrumbs({ items }: { items: { label: string; href?: Route }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
      <ol className="flex flex-wrap gap-2">
        {items.map((item, index) =>
          item.href && index < items.length - 1 ? (
            <li key={item.label}>
              <Link href={item.href} className="hover:text-primary">
                {item.label}
              </Link>
              <span aria-hidden="true"> /</span>
            </li>
          ) : (
            <li key={item.label} aria-current="page" className="text-foreground">
              {item.label}
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}
