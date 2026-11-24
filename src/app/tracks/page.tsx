import { Music2 } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { buildMetadata } from "@/lib/seo/metadata";

// Empty section: not indexed and not in the sitemap until it has published content.
export const metadata = buildMetadata({
  title: "Tracks Played in DJ Sets",
  description: "Tracks and versions, and the DJ sets they were played in.",
  path: "/tracks",
  noIndex: true,
});

export default function TracksPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="Tracks"
        description="Tracks and versions, and the DJ sets they were played in."
      />
      <EmptyState
        className="mt-10"
        icon={Music2}
        title="No tracks yet"
        description="Track pages are built from published tracklists. Add a set and its tracks will appear here."
        action={
          <Button asChild>
            <Link href="/sets/new">Add a DJ set</Link>
          </Button>
        }
      />
    </div>
  );
}
