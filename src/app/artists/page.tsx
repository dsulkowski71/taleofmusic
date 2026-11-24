import { Users } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { buildMetadata } from "@/lib/seo/metadata";

// Empty section: not indexed and not in the sitemap until it has published content.
export const metadata = buildMetadata({
  title: "DJs and Producers",
  description: "DJs and producers, with every set they played and every track linked to them.",
  path: "/artists",
  noIndex: true,
});

export default function ArtistsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="Artists"
        description="DJs and producers, with every set they played and every track linked to them."
      />
      <EmptyState
        className="mt-10"
        icon={Users}
        title="No artists yet"
        description="Artist pages are created from published DJ sets and their tracklists. Adding a set is the fastest way to get an artist listed."
        action={
          <Button asChild>
            <Link href="/sets/new">Add a DJ set</Link>
          </Button>
        }
      />
    </div>
  );
}
