import type { Route } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SuggestForm, type SuggestRow } from "@/features/community/components/suggest-form";
import { VoteButtons } from "@/features/community/components/vote-buttons";
import { submissionKindLabels } from "@/features/community/schema";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import { getCurrentUser } from "@/server/auth/session";
import { openSuggestionsForSet } from "@/server/community/submissions";
import { getDb } from "@/server/db/client";
import type { PublicSet } from "@/server/sets/public-sets";

function rowLabel(entry: PublicSet["entries"][number]): string {
  const time = entry.startSeconds === null ? "" : ` (${formatTimestamp(entry.startSeconds)})`;
  const name =
    entry.identification === "unidentified" && !entry.title
      ? "ID"
      : [entry.artist, entry.title].filter(Boolean).join(" – ");
  return `${entry.position}. ${name}${time}`;
}

/**
 * Community suggestions under a tracklist: open suggestions (clearly unconfirmed, with votes)
 * and the form to send one. Signed-out visitors get a link to sign in.
 */
export async function CommunitySection({
  set,
  initialPosition,
  initialKind,
}: {
  set: PublicSet;
  initialPosition?: number;
  initialKind?: "missing_track";
}) {
  const [user, suggestions] = await Promise.all([
    getCurrentUser(),
    openSuggestionsForSet(getDb(), set.id),
  ]);
  const rows: SuggestRow[] = set.entries.map((entry) => ({
    position: entry.position,
    label: rowLabel(entry),
    isId: entry.identification === "unidentified",
    confirmed: entry.officiallyConfirmed,
  }));
  const suggest = initialKind ? "missing" : initialPosition ? String(initialPosition) : "";
  const next = `/sets/${set.slug}${suggest ? `?suggest=${suggest}` : ""}#suggest`;

  return (
    <section id="suggest" aria-labelledby="suggest-heading" className="mt-12 scroll-mt-8">
      <h2 id="suggest-heading" className="text-lg font-bold">
        Know a track? Help complete this tracklist
      </h2>

      {suggestions.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-sm font-semibold">Community suggestions — not confirmed</h3>
          <ul className="mt-2 divide-y divide-border border-y border-border">
            {suggestions.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              >
                <span className="min-w-0">
                  <span className="text-muted-foreground">
                    {submissionKindLabels[item.kind]}
                    {item.position ? ` · #${item.position}` : ""}
                    {item.startSeconds !== null ? ` · ${formatTimestamp(item.startSeconds)}` : ""}
                    {": "}
                  </span>
                  <span className="font-semibold">
                    {item.proposal.artist} – {item.proposal.title}
                    {item.proposal.version ? ` (${item.proposal.version})` : ""}
                  </span>
                  <span className="text-muted-foreground">
                    {" "}
                    · suggested by{" "}
                    {item.submitter.profileSlug ? (
                      <Link
                        href={`/members/${item.submitter.profileSlug}` as Route}
                        className="underline"
                      >
                        {item.submitter.displayName}
                      </Link>
                    ) : (
                      item.submitter.displayName
                    )}
                  </span>
                </span>
                {user && user.id !== item.submitter.id ? (
                  <VoteButtons submissionId={item.id} up={item.votes.up} down={item.votes.down} />
                ) : (
                  <span className="tabular text-xs text-muted-foreground">
                    +{item.votes.up} / −{item.votes.down}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {user ? (
        <SuggestForm
          // A new row or "Missing a track" link opens the form fresh with that choice.
          key={suggest}
          setId={set.id}
          rows={rows}
          initialPosition={initialPosition}
          initialKind={initialKind}
        />
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">
            Sign in to submit an ID, suggest an edit or add a missing track.
          </p>
          <Button asChild variant="outline">
            <Link href={`/sign-in?next=${encodeURIComponent(next)}` as Route}>
              Sign in to suggest
            </Link>
          </Button>
        </div>
      )}
    </section>
  );
}
