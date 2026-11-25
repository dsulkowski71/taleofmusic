import { notFound } from "next/navigation";
import { z } from "zod";
import { ModerationDetail } from "@/features/community/components/moderation-views";
import { buildMetadata } from "@/lib/seo/metadata";
import { getModerator } from "@/server/auth/require-moderator";
import { getSubmissionDetail } from "@/server/community/submissions";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";
export const metadata = buildMetadata({
  title: "Moderation",
  description: "Community suggestion.",
  path: "/moderation",
  noIndex: true,
});

type Props = { params: Promise<{ id: string }> };

export default async function ModerationItemPage({ params }: Props) {
  if (!(await getModerator())) notFound();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const item = await getSubmissionDetail(getDb(), id);
  if (!item) notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <ModerationDetail item={item} base="/moderation" />
    </div>
  );
}
