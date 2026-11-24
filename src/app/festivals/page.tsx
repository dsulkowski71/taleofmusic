import { Tent } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { buildMetadata } from "@/lib/seo/metadata";

// Empty section: not indexed and not in the sitemap until it has published content.
export const metadata = buildMetadata({
  title: "Electronic Music Festivals",
  description: "Festivals and their yearly editions, with the sets recorded on each stage.",
  path: "/festivals",
  noIndex: true,
});

export default function FestivalsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="Festivals"
        description="Festivals and their yearly editions, with the sets recorded on each stage."
      />
      <EmptyState
        className="mt-10"
        icon={Tent}
        title="No festivals yet"
        description="Festival pages are created from published sets recorded at them. Add a festival set to get it listed."
        action={
          <Button asChild>
            <Link href="/sets/new">Add a DJ set</Link>
          </Button>
        }
      />
    </div>
  );
}
