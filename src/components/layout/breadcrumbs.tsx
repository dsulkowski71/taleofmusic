import type { Route } from "next";

/**
 * Breadcrumb trail. Owner's call: no visible trail on pages (it cluttered the top); search
 * engines still get the trail from each page's BreadcrumbList structured data. Kept as a
 * component so pages can show it again in one place.
 */
export function Breadcrumbs(_props: { items: { label: string; href?: Route }[] }) {
  return null;
}
