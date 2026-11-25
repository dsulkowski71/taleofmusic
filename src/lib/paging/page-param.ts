/** Public list pages show this many items per page. */
export const PUBLIC_PAGE_SIZE = 60;

/** `?page=` as a whole number from 1 to 1000; anything else is page 1. */
export function parsePageParam(value: string | string[] | undefined): number {
  const page = Number.parseInt(typeof value === "string" ? value : "1", 10);
  return Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1;
}

/** Path of a list page: page 1 has no parameter (one canonical address). */
export function pagePath(base: string, page: number): string {
  return page > 1 ? `${base}?page=${page}` : base;
}
