import { ScanSearch } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { buildMetadata } from "@/lib/seo/metadata";

// Empty section: not indexed and not in the sitemap until it has published content.
export const metadata = buildMetadata({
  title: "ID Hunter: Unidentified Tracks",
  description: "Unidentified tracks from DJ sets, waiting for someone who knows the ID.",
  path: "/id-hunter",
  noIndex: true,
});

export default function IdHunterPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="ID Hunter"
        description="Unidentified tracks from DJ sets, waiting for someone who knows the ID."
      />
      <EmptyState
        className="mt-10"
        icon={ScanSearch}
        title="No open IDs yet"
        description="When a published tracklist has an unidentified track, it's listed here so anyone who recognises it can submit the ID."
        action={
          <Button asChild>
            <Link href="/sets/new">Add a DJ set</Link>
          </Button>
        }
      />
    </div>
  );
}
