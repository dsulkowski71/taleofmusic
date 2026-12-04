import { desc, eq, inArray } from "drizzle-orm";
import type { Route } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isDatabaseConfigured, serverEnv } from "@/config/env.server";
import { requireAdmin } from "@/server/admin/require-admin";
import { getDb } from "@/server/db/client";
import { djSets, foundSets, watchSources } from "@/server/db/schema";
import { SOURCE_KINDS } from "@/server/discovery/rules";
import {
  addAnywayAction,
  addSourceAction,
  checkNowAction,
  dismissAction,
  recheckAction,
  removeSourceAction,
  toggleSourceAction,
} from "./actions";

export const dynamic = "force-dynamic";

const PLATFORM = { youtube: "YouTube", soundcloud: "SoundCloud", mixcloud: "Mixcloud" } as const;

const when = (date: Date | null) =>
  date ? date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "never";

async function load() {
  const db = getDb();
  const sources = await db.select().from(watchSources).orderBy(watchSources.label);
  const found = await db
    .select({
      id: foundSets.id,
      platform: foundSets.platform,
      url: foundSets.url,
      title: foundSets.title,
      status: foundSets.status,
      reason: foundSets.reason,
      tracks: foundSets.tracks,
      namedTracks: foundSets.namedTracks,
      checks: foundSets.checks,
      readAfter: foundSets.readAfter,
      foundAt: foundSets.foundAt,
      source: watchSources.label,
      setId: foundSets.djSetId,
      setSlug: djSets.slug,
    })
    .from(foundSets)
    .leftJoin(watchSources, eq(watchSources.id, foundSets.sourceId))
    .leftJoin(djSets, eq(djSets.id, foundSets.djSetId))
    .where(inArray(foundSets.status, ["published", "draft", "waiting", "new"]))
    .orderBy(desc(foundSets.foundAt))
    .limit(300);
  return { sources, found };
}

type Found = Awaited<ReturnType<typeof load>>["found"][number];

function FoundList({ items, waiting }: { items: Found[]; waiting?: boolean }) {
  if (items.length === 0) {
    return <p className="mt-3 text-sm text-muted-foreground">Nothing here yet.</p>;
  }
  return (
    <ul className="mt-3 divide-y divide-border border-y border-border text-sm">
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
          <span className="min-w-0 flex-1">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold hover:text-primary hover:underline"
            >
              {item.title ?? item.url}
            </a>
            <span className="block text-xs text-muted-foreground">
              {PLATFORM[item.platform]} · {item.source ?? "removed channel"} · found{" "}
              {when(item.foundAt)} · {item.namedTracks}/{item.tracks} tracks named
              {item.status === "new" ? ` · first check ${when(item.readAfter)}` : ""}
              {item.reason ? ` · ${item.reason}` : ""}
            </span>
          </span>
          {item.setId ? (
            <span className="flex items-center gap-3">
              <span
                className={
                  item.status === "published"
                    ? "rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground"
                    : "rounded-full bg-muted px-2.5 py-0.5 text-xs font-bold"
                }
              >
                {item.status === "published" ? "Published" : "Draft"}
              </span>
              {item.status === "published" && item.setSlug ? (
                <Link
                  href={`/sets/${item.setSlug}` as Route}
                  className="font-semibold text-primary hover:underline"
                >
                  View
                </Link>
              ) : null}
              <Link
                href={`/admin/sets/${item.setId}` as Route}
                className="font-semibold text-primary hover:underline"
              >
                Edit
              </Link>
            </span>
          ) : waiting ? (
            <span className="flex items-center gap-2">
              <form action={recheckAction}>
                <input type="hidden" name="id" value={item.id} />
                <Button type="submit" size="sm">
                  Check again
                </Button>
              </form>
              <form action={addAnywayAction}>
                <input type="hidden" name="id" value={item.id} />
                <Button type="submit" size="sm" variant="outline">
                  Add without tracklist
                </Button>
              </form>
              <form action={dismissAction}>
                <input type="hidden" name="id" value={item.id} />
                <Button type="submit" size="sm" variant="ghost">
                  Dismiss
                </Button>
              </form>
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * Finding sets automatically: the channels to watch and what was found on them, split into
 * uploads with a tracklist (made into sets) and without (checked again for a few days).
 */
export default async function DiscoveryPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string }>;
}) {
  await requireAdmin();
  const { msg } = await searchParams;
  if (!isDatabaseConfigured()) {
    return <PageHeader title="Find sets" description="Set DATABASE_URL on the server to start." />;
  }
  let data: Awaited<ReturnType<typeof load>>;
  try {
    data = await load();
  } catch {
    return (
      <PageHeader
        title="Find sets"
        description="Apply the waiting database migration in System first."
      />
    );
  }
  const { sources, found } = data;
  const withTl = found.filter((f) => f.status === "published" || f.status === "draft");
  const without = found.filter((f) => f.status === "waiting");
  const queued = found.filter((f) => f.status === "new");

  return (
    <>
      <PageHeader
        title="Find sets"
        description="Channels and profiles checked every day for new sets. Uploads with a tracklist become sets; the rest wait and are checked again for about two weeks."
      />
      {msg ? (
        <p role="status" className="mt-4 rounded-lg bg-accent px-4 py-3 text-sm">
          {msg}
        </p>
      ) : null}
      {!serverEnv.MAINTENANCE_TOKEN ? (
        <p className="mt-4 text-sm text-muted-foreground">
          The daily check needs the maintenance token (see System). Until then use “Check now”.
        </p>
      ) : null}

      <section aria-labelledby="add-heading" className="mt-8 max-w-3xl">
        <h2 id="add-heading" className="text-xl font-bold">
          Add a channel
        </h2>
        <form action={addSourceAction} className="mt-3 grid gap-3 sm:grid-cols-[10rem_1fr]">
          <label className="text-sm font-semibold" htmlFor="platform">
            Platform
          </label>
          <select
            id="platform"
            name="platform"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            defaultValue="youtube"
          >
            <option value="youtube">YouTube</option>
            <option value="soundcloud">SoundCloud</option>
            <option value="mixcloud">Mixcloud</option>
          </select>
          <label className="text-sm font-semibold" htmlFor="handle">
            Link or name
          </label>
          <Input
            id="handle"
            name="handle"
            required
            placeholder="https://www.youtube.com/@cercle · mixcloud.com/… · soundcloud.com/…"
          />
          <label className="text-sm font-semibold" htmlFor="kind">
            Type
          </label>
          <select
            id="kind"
            name="kind"
            defaultValue="other"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            {SOURCE_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
          <label className="text-sm font-semibold" htmlFor="label">
            Name on the list
          </label>
          <Input id="label" name="label" placeholder="Cercle · for a DJ's channel: the DJ's name" />
          <span />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="autoPublish" defaultChecked className="size-4" />
            Publish sets with a tracklist without review
          </label>
          <span />
          <Button type="submit" className="justify-self-start">
            Add and check now
          </Button>
        </form>
      </section>

      <section aria-labelledby="sources-heading" className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="sources-heading" className="text-xl font-bold">
            Watched channels ({sources.length})
          </h2>
          <form action={checkNowAction}>
            <Button type="submit" variant="outline" size="sm">
              Check now
            </Button>
          </form>
        </div>
        {sources.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No channels yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border border-y border-border text-sm">
            {sources.map((source) => (
              <li key={source.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{source.label}</span>{" "}
                  <span className="text-muted-foreground">
                    {PLATFORM[source.platform]} · {source.handle} ·{" "}
                    {SOURCE_KINDS.find((k) => k.value === source.kind)?.label.split(" (")[0] ??
                      "Other"}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Checked {when(source.lastCheckedAt)}
                    {source.active ? "" : " · paused"}
                    {source.autoPublish ? " · publishes automatically" : " · drafts for review"}
                    {source.lastError ? ` · ${source.lastError}` : ""}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  <form action={checkNowAction}>
                    <input type="hidden" name="id" value={source.id} />
                    <Button type="submit" size="sm" variant="ghost">
                      Check
                    </Button>
                  </form>
                  <form action={toggleSourceAction} className="flex items-center gap-1">
                    <input type="hidden" name="id" value={source.id} />
                    <input type="hidden" name="field" value="kind" />
                    <label className="sr-only" htmlFor={`kind-${source.id}`}>
                      Type of {source.label}
                    </label>
                    <select
                      id={`kind-${source.id}`}
                      name="value"
                      defaultValue={source.kind}
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {SOURCE_KINDS.map((k) => (
                        <option key={k.value} value={k.value}>
                          {k.label.split(" (")[0]}
                        </option>
                      ))}
                    </select>
                    <Button type="submit" size="sm" variant="ghost">
                      Save type
                    </Button>
                  </form>
                  <form action={toggleSourceAction}>
                    <input type="hidden" name="id" value={source.id} />
                    <input type="hidden" name="field" value="autoPublish" />
                    <input type="hidden" name="value" value={String(!source.autoPublish)} />
                    <Button type="submit" size="sm" variant="ghost">
                      {source.autoPublish ? "Drafts only" : "Auto-publish"}
                    </Button>
                  </form>
                  <form action={toggleSourceAction}>
                    <input type="hidden" name="id" value={source.id} />
                    <input type="hidden" name="field" value="active" />
                    <input type="hidden" name="value" value={String(!source.active)} />
                    <Button type="submit" size="sm" variant="ghost">
                      {source.active ? "Pause" : "Resume"}
                    </Button>
                  </form>
                  <form action={removeSourceAction}>
                    <input type="hidden" name="id" value={source.id} />
                    <Button type="submit" size="sm" variant="ghost">
                      Remove
                    </Button>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="with-heading" className="mt-10">
        <h2 id="with-heading" className="text-xl font-bold">
          With tracklist ({withTl.length})
        </h2>
        <FoundList items={withTl} />
      </section>

      <section aria-labelledby="queue-heading" className="mt-10">
        <h2 id="queue-heading" className="text-xl font-bold">
          Not read yet ({queued.length})
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Found on the channels (checked every 12 hours) and waiting for their first read: 12 hours
          after they were found (time for a tracklist in the comments). “Check again” reads one now.
        </p>
        <FoundList items={queued} waiting />
      </section>

      <section aria-labelledby="without-heading" className="mt-10">
        <h2 id="without-heading" className="text-xl font-bold">
          Without tracklist ({without.length})
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Each upload is first read 12 hours after it was found, so people have time to post the
          tracklist in the comments; without one it is checked again once a day, for two weeks.
          These pages wouldn&apos;t be indexed by Google until they have one.
        </p>
        <FoundList items={without} waiting />
      </section>
    </>
  );
}
