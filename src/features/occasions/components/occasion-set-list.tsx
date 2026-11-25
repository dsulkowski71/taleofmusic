import type { Route } from "next";
import Link from "next/link";
import type { OccasionSet } from "@/server/catalog/occasion-pages";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Sets played at one festival edition or event, grouped by stage when stages are known. */
export function OccasionSetList({ sets }: { sets: OccasionSet[] }) {
  const stageNames = [...new Set(sets.map((s) => s.stage).filter((s): s is string => Boolean(s)))];
  const groups =
    stageNames.length > 0
      ? [
          ...stageNames.map((stage) => ({ stage, sets: sets.filter((s) => s.stage === stage) })),
          { stage: "Other sets", sets: sets.filter((s) => !s.stage) },
        ].filter((group) => group.sets.length > 0)
      : [{ stage: null, sets }];

  return (
    <div className="space-y-10">
      {groups.map((group) => (
        <section key={group.stage ?? "all"} aria-label={group.stage ?? "DJ sets"}>
          {group.stage ? <h3 className="text-base font-bold">{group.stage}</h3> : null}
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {group.sets.map((set) => (
              <li
                key={set.slug}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
              >
                <span className="min-w-0">
                  <Link
                    href={`/sets/${set.slug}` as Route}
                    className="font-semibold hover:text-primary"
                  >
                    {set.displayTitle}
                  </Link>
                  {set.performers.length > 0 ? (
                    <span className="block text-sm text-muted-foreground">
                      {set.performers.map((p, index) => (
                        <span key={p.slug}>
                          {index > 0 ? " b2b " : null}
                          {p.isPublic ? (
                            <Link
                              href={`/artists/${p.slug}` as Route}
                              className="hover:text-primary hover:underline"
                            >
                              {p.name}
                            </Link>
                          ) : (
                            p.name
                          )}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </span>
                {set.performedOn ? (
                  <time
                    dateTime={set.performedOn}
                    className="tabular text-sm text-muted-foreground"
                  >
                    {dateFormatter.format(new Date(`${set.performedOn}T00:00:00Z`))}
                  </time>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function formatDay(date: string): string {
  return dateFormatter.format(new Date(`${date}T00:00:00Z`));
}
