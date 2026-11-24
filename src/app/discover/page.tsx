import { Compass } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { buildMetadata } from "@/lib/seo/metadata";

// Empty section: not indexed and not in the sitemap until it has published content.
export const metadata = buildMetadata({
  title: "Discover DJ Sets",
  description: "New and notable DJ sets from clubs and festivals, picked from what's published.",
  path: "/discover",
  noIndex: true,
});

export default function DiscoverPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="Discover"
        description="New and notable DJ sets from clubs and festivals, picked from what's published."
      />
      <EmptyState
        className="mt-10"
        icon={Compass}
        title="Nothing to discover yet"
        description="Published DJ sets will show up here. Know a set worth listing? Paste its link to add it."
        action={
          <Button asChild>
            <Link href="/sets/new">Add a DJ set</Link>
          </Button>
        }
      />
    </div>
  );
}
