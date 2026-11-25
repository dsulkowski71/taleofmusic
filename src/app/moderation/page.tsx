import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import {
  ModerationQueue,
  parseStatusFilter,
} from "@/features/community/components/moderation-views";
import { buildMetadata } from "@/lib/seo/metadata";
import { getModerator } from "@/server/auth/require-moderator";
import { listModerationQueue } from "@/server/community/submissions";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";
export const metadata = buildMetadata({
  title: "Moderation",
  description: "Community suggestions waiting for a decision.",
  path: "/moderation",
  noIndex: true,
});

type Props = { searchParams: Promise<{ status?: string | string[] }> };

export default async function ModerationPage({ searchParams }: Props) {
  if (!(await getModerator())) notFound();
  const status = parseStatusFilter((await searchParams).status);
  const items = await listModerationQueue(getDb(), { status });
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="Moderation"
        description="Check each suggestion against the recording and the evidence. Votes are opinions — they never decide."
      />
      <ModerationQueue items={items} status={status} base="/moderation" />
    </div>
  );
}
