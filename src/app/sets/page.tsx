import { Disc3 } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { buildMetadata } from "@/lib/seo/metadata";

// Empty section: not indexed and not in the sitemap until it has published content.
export const metadata = buildMetadata({
  title: "DJ Sets with Tracklists",
  description:
    "Recorded DJ sets from clubs and festivals, each with its tracklist and where to listen.",
  path: "/sets",
  noIndex: true,
});

export default function SetsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="DJ Sets"
        description="Recorded DJ sets from clubs and festivals, each with its tracklist and where to listen."
      />
      <EmptyState
        className="mt-10"
        icon={Disc3}
        title="No DJ sets published yet"
        description="Sets appear here once they're added and their tracklist is checked. Paste a YouTube, SoundCloud or Mixcloud link to add one."
        action={
          <Button asChild>
            <Link href="/sets/new">Add a DJ set</Link>
          </Button>
        }
      />
    </div>
  );
}
