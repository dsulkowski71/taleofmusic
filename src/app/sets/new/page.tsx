import { CircleCheck } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AddSetForm } from "@/features/dj-sets/components/add-set-form";
import { getCurrentUser } from "@/server/auth/session";
import { PageHeader } from "@/components/layout/page-header";
import { parseSetUrl, setPlatforms, supportedPlatformsLabel } from "@/features/dj-sets/platforms";
import { Omnibox } from "@/features/search/components/omnibox";
import { buildMetadata } from "@/lib/seo/metadata";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Add a DJ Set",
  description: "Paste a link to a DJ set on YouTube, SoundCloud or Mixcloud to add it.",
  path: "/sets/new",
  noIndex: true,
});

type AddSetPageProps = {
  searchParams: Promise<{ url?: string | string[] }>;
};

export default async function AddSetPage({ searchParams }: AddSetPageProps) {
  const { url } = await searchParams;
  const rawUrl = typeof url === "string" ? url : "";
  // Validated again on the server; the link is only parsed, never fetched here.
  const parsed = rawUrl ? parseSetUrl(rawUrl) : null;
  const user = parsed?.ok ? await getCurrentUser() : null;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="Add a DJ set"
        description={`Paste a link to a set on ${supportedPlatformsLabel}.`}
      />

      {parsed?.ok ? (
        <div className="mt-10 max-w-3xl space-y-6">
          <section
            aria-labelledby="link-heading"
            className="rounded-lg border border-border bg-card p-6"
          >
            <h2 id="link-heading" className="flex items-center gap-2 text-lg font-bold">
              <CircleCheck className="size-5 text-primary" aria-hidden="true" />
              {setPlatforms[parsed.platform].name} link recognised
            </h2>
            <p className="mt-3 text-sm break-all text-muted-foreground">{parsed.url}</p>
          </section>

          {user ? (
            <AddSetForm url={parsed.url} />
          ) : (
            <section
              aria-labelledby="signin-heading"
              className="rounded-2xl border border-border bg-card p-6"
            >
              <h2 id="signin-heading" className="text-lg font-bold">
                Sign in to add this set
              </h2>
              <p className="mt-2 max-w-[60ch] text-sm text-muted-foreground">
                Members add sets from a link; the details and tracklist are filled in for you and
                an editor checks them before the set is published.
              </p>
              <Button asChild className="mt-4">
                <Link
                  href={
                    `/sign-in?next=${encodeURIComponent(`/sets/new?url=${encodeURIComponent(parsed.url)}`)}` as Route
                  }
                >
                  Sign in to add
                </Link>
              </Button>
            </section>
          )}

          <div>
            <h2 className="mb-4 text-lg font-bold">Try another link</h2>
            <Omnibox label="Paste a link to a DJ set" />
          </div>
        </div>
      ) : (
        <div className="mt-10 max-w-4xl">
          {rawUrl && parsed && !parsed.ok ? (
            <p role="alert" className="mb-6 text-destructive">
              {parsed.reason === "unsupported_platform"
                ? "That link isn't from YouTube, SoundCloud or Mixcloud."
                : "That link doesn't point to a single set. Paste the link to the set itself."}
            </p>
          ) : null}
          <Omnibox label="Paste a link to a DJ set" defaultValue={rawUrl} autoFocus />
        </div>
      )}
    </div>
  );
}
