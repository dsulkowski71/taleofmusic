import { Inbox } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { DeleteAccountForm } from "@/features/accounts/components/delete-account-form";
import { StatusBadge } from "@/features/community/components/status-badge";
import { submissionKindLabels } from "@/features/community/schema";
import { buildMetadata } from "@/lib/seo/metadata";
import { signOutAction } from "@/app/account/actions";
import { canModerate, getCurrentUser } from "@/server/auth/session";
import { listUserSubmissions } from "@/server/community/submissions";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Your account",
  description: "Your suggestions and what moderators decided.",
  path: "/account",
  noIndex: true,
});

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/account" as never);
  const items = await listUserSubmissions(getDb(), user.id);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title={`Hi, ${user.displayName}`}
        description="Your suggestions and what moderators decided."
      />
      <div className="mt-6 flex flex-wrap gap-3">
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
          Your suggestions
        </h2>
        {items.length === 0 ? (
          <EmptyState
            className="mt-6"
            icon={Inbox}
            title="No suggestions yet"
            description="Know a track ID or spotted a mistake in a tracklist? Open the set and use “Suggest a track” under the tracklist."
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
      </section>

      <section
        aria-labelledby="delete-heading"
        className="mt-16 max-w-4xl border-t border-border pt-8"
      >
        <h2 id="delete-heading" className="text-lg font-bold">
          Delete your account
        </h2>
        <p className="mt-2 max-w-[65ch] text-sm text-muted-foreground">
          Your account, suggestions, votes and evidence are deleted for good. Corrections already
          accepted into tracklists stay, without your name. See the{" "}
          <Link href="/privacy" className="text-primary hover:underline">
            privacy policy
          </Link>
          .
        </p>
        <DeleteAccountForm />
      </section>
    </div>
  );
}
