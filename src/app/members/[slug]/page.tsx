import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { submissionKindLabels } from "@/features/community/schema";
import { buildMetadata } from "@/lib/seo/metadata";
import { getPublicProfile } from "@/server/community/submissions";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const lookup = cache(async (slug: string) =>
  isDatabaseConfigured() ? getPublicProfile(getDb(), slug) : null,
);

const monthYear = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

// Member pages are about people, not music: kept out of search engines.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const profile = await lookup((await params).slug);
  if (!profile) return { title: "Member not found", robots: { index: false, follow: false } };
  return buildMetadata({
    title: `${profile.displayName} – contributions`,
    description: `${profile.displayName}'s accepted track IDs and tracklist corrections.`,
    path: `/members/${(await params).slug}`,
    noIndex: true,
  });
}

export default async function MemberPage({ params }: Props) {
  const profile = await lookup((await params).slug);
  if (!profile) notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title={profile.displayName}
        description={`Member since ${monthYear.format(profile.memberSince)} · ${profile.accepted} accepted ${profile.accepted === 1 ? "contribution" : "contributions"}`}
      />
      {profile.contributions.length === 0 ? (
        <p className="mt-8 text-muted-foreground">No accepted contributions yet.</p>
      ) : (
        <ul
          aria-label="Accepted contributions"
          className="mt-8 max-w-4xl divide-y divide-border border-y border-border"
        >
          {profile.contributions.map((c) => (
            <li key={c.id} className="py-3">
              <span className="font-semibold">
                {c.artist} – {c.title}
              </span>
              <span className="block text-sm text-muted-foreground">
                {submissionKindLabels[c.kind]} in{" "}
                <Link href={`/sets/${c.setSlug}` as Route} className="text-primary underline">
                  {c.setTitle}
                </Link>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
