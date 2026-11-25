import { Inbox } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { resendVerificationAction } from "@/app/account/actions";
import { ActionForm } from "@/features/accounts/components/action-form";
import { StatusBadge } from "@/features/community/components/status-badge";
import { submissionKindLabels } from "@/features/community/schema";
import { buildMetadata } from "@/lib/seo/metadata";
import { signOutAction } from "@/app/account/actions";
import { canModerate, getCurrentUser } from "@/server/auth/session";
import { AdminPagination } from "@/features/catalog-admin/components/admin-list-controls";
import { contributionStats, listUserSubmissions } from "@/server/community/submissions";
import { isMailEnabled } from "@/server/mail/mailer";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Your account",
  description: "Your suggestions and what moderators decided.",
  path: "/account",
  noIndex: true,
});

type Props = { searchParams: Promise<{ page?: string | string[] }> };

export default async function AccountPage({ searchParams }: Props) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/account" as never);
  const page = Math.max(1, Number.parseInt(String((await searchParams).page ?? "1"), 10) || 1);
  const [items, stats] = await Promise.all([
    listUserSubmissions(getDb(), user.id, { page }),
    contributionStats(getDb(), user.id),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title={`Hi, ${user.displayName}`}
        description="Your suggestions and what moderators decided."
      />
      {isMailEnabled() && !user.emailVerified ? (
        <section
          aria-labelledby="verify-heading"
          className="mt-8 max-w-3xl rounded-lg border border-primary/50 p-5"
        >
          <h2 id="verify-heading" className="font-bold">
            Confirm your email address
          </h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            Open the link we sent to {user.email} to start sending suggestions and voting.
          </p>
          <ActionForm
            action={resendVerificationAction}
            fields={[]}
            submitLabel="Send the link again"
            variant="outline"
          />
        </section>
      ) : null}
      <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-3 text-sm">
        {(
          [
            ["Suggestions", stats.total],
            ["Waiting", stats.open],
            ["Accepted", stats.accepted],
            ["Not accepted", stats.rejected + stats.duplicate],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular text-2xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <Link href="/account/settings">Settings</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/account/saved">Saved</Link>
        </Button>
        {user.profilePublic && user.profileSlug ? (
          <Button asChild variant="outline">
            <Link href={`/members/${user.profileSlug}` as Route}>Public profile</Link>
          </Button>
        ) : null}
        {canModerate(user) ? (
          <Button asChild>
            <Link href="/moderation">Moderation queue</Link>
          </Button>
        ) : null}
        <form action={signOutAction}>
          <Button type="submit" variant="outline">
            Sign out
          </Button>
        </form>
      </div>

      <section aria-labelledby="submissions-heading" className="mt-10 max-w-4xl">
        <h2 id="submissions-heading" className="text-xl font-bold">
          Your contributions
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Open one to see its history and moderator notes, add evidence or withdraw it.
        </p>
        {items.length === 0 ? (
          <EmptyState
            className="mt-6"
            icon={Inbox}
            title="No suggestions yet"
            description="Know a track ID or spotted a mistake in a tracklist? Open the set and use “Suggest an edit” or “Submit an ID” next to a track."
            action={
              <Button asChild variant="outline">
                <Link href="/id-hunter">Find open IDs</Link>
              </Button>
            }
          />
        ) : (
          <ul className="mt-4 divide-y divide-border border-y border-border">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                <div className="min-w-0">
                  <Link
                    href={`/account/submissions/${item.id}` as Route}
                    className="font-semibold hover:text-primary"
                  >
                    {item.proposal.artist} – {item.proposal.title}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {submissionKindLabels[item.kind]} · {item.set.title}
                  </p>
                </div>
                <StatusBadge status={item.status} />
              </li>
            ))}
          </ul>
        )}
        <AdminPagination base="/account" params={{}} page={page} hasMore={items.hasMore} />
      </section>
    </div>
  );
}
