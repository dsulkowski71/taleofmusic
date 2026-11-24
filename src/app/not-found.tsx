import { MapPinOff } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Omnibox } from "@/features/search/components/omnibox";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <MapPinOff className="size-10 text-primary" aria-hidden="true" strokeWidth={1.75} />
      <h1 className="mt-6 font-display text-4xl sm:text-6xl">Page not found</h1>
      <p className="mt-4 max-w-[60ch] text-lg text-muted-foreground">
        This address doesn&apos;t lead to a page. It may have moved, or the link has a typo. Search
        for what you were after, or start from the home page.
      </p>
      <Omnibox className="mt-10 max-w-4xl" />
      <Button asChild variant="outline" className="mt-4">
        <Link href="/">Go to the home page</Link>
      </Button>
    </div>
  );
}
