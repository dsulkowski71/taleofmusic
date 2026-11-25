import type { Route } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/layout/page-header";
import { EvidenceForm } from "@/features/community/components/evidence-form";
import { StatusBadge } from "@/features/community/components/status-badge";
import { WithdrawButton } from "@/features/community/components/withdraw-button";
import { SubmissionHistory } from "@/features/community/components/submission-history";
import { OPEN_STATUSES, submissionKindLabels } from "@/features/community/schema";
import { formatTimestamp } from "@/features/set-editor/timestamps";
import { buildMetadata } from "@/lib/seo/metadata";
import { getCurrentUser } from "@/server/auth/session";
import { getSubmissionDetail } from "@/server/community/submissions";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Your suggestion",
  description: "Status, moderator notes and evidence for your suggestion.",
  path: "/account",
  noIndex: true,
});

type Props = { params: Promise<{ id: string }> };

export default async function SubmissionPage({ params }: Props) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/sign-in?next=/account/submissions/${id}` as never);
  if (!z.uuid().safeParse(id).success) notFound();
  const item = await getSubmissionDetail(getDb(), id, { userId: user.id });
  if (!item) notFound();
  const open = OPEN_STATUSES.includes(item.status);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <p className="text-sm">
        <Link href="/account" className="text-muted-foreground hover:text-primary">
          ← Your suggestions
        </Link>
      </p>
      <PageHeader
        title={`${item.proposal.artist} – ${item.proposal.title}`}
        description={`${submissionKindLabels[item.kind]} for ${item.set.title}`}
      />
      <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 text-sm">
        <div>
          <dt className="text-muted-foreground">Status</dt>
          <dd className="mt-1">
            <StatusBadge status={item.status} />
          </dd>
        </div>
        {item.startSeconds !== null ? (
          <div>
            <dt className="text-muted-foreground">Time in the set</dt>
            <dd className="tabular font-semibold">{formatTimestamp(item.startSeconds)}</dd>
          </div>
        ) : null}
        {item.proposal.version ? (
          <div>
            <dt className="text-muted-foreground">Version</dt>
            <dd className="font-semibold">{item.proposal.version}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-muted-foreground">Community votes</dt>
          <dd className="tabular font-semibold">
            +{item.votes.up} / −{item.votes.down}
          </dd>
        </div>
        {item.set.visibility === "published" ? (
          <div>
            <dt className="text-muted-foreground">Set</dt>
            <dd className="font-semibold">
              <Link
                href={`/sets/${item.set.slug}` as Route}
                className="hover:text-primary hover:underline"
              >
                Open the set
              </Link>
            </dd>
          </div>
        ) : null}
      </dl>
      {item.details ? (
        <p className="mt-6 max-w-[65ch] whitespace-pre-line">{item.details}</p>
      ) : null}
      {open ? <WithdrawButton submissionId={item.id} /> : null}

      <section aria-labelledby="history-heading" className="mt-10 max-w-3xl">
        <h2 id="history-heading" className="text-xl font-bold">
          History
        </h2>
        <SubmissionHistory events={item.events} />
      </section>

      <section aria-labelledby="evidence-heading" className="mt-10 max-w-3xl">
        <h2 id="evidence-heading" className="text-xl font-bold">
          Evidence
        </h2>
        {item.evidence.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No evidence yet.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {item.evidence.map((evidence) => (
              <li key={evidence.id} className="break-words">
                {evidence.url ? (
                  <a
                    href={evidence.url}
                    rel="nofollow ugc noopener noreferrer"
                    target="_blank"
                    className="text-primary hover:underline"
                  >
                    {evidence.url}
                  </a>
                ) : null}
                {evidence.note ? (
                  <span className="block whitespace-pre-line">{evidence.note}</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {open ? <EvidenceForm submissionId={item.id} /> : null}
      </section>
    </div>
  );
}
