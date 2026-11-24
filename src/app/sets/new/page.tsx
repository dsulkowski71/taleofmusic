import { CircleCheck, Clock } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { parseSetUrl, setPlatforms, supportedPlatformNames } from "@/features/dj-sets/platforms";
import { Omnibox } from "@/features/search/components/omnibox";
import { buildMetadata } from "@/lib/seo/metadata";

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

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="Add a DJ set"
        description={`Paste a link to a set on ${supportedPlatformNames.join(", ")}.`}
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

          <section
            aria-labelledby="import-heading"
            className="rounded-lg border border-dashed border-input p-6"
          >
            <h2 id="import-heading" className="flex items-center gap-2 text-lg font-bold">
              <Clock className="size-5 text-muted-foreground" aria-hidden="true" />
              Adding sets opens soon
            </h2>
            <p className="mt-2 max-w-[60ch] text-muted-foreground">
              Importing the set details and tracklist from this link isn&apos;t available yet, so
              nothing was saved. Come back with the same link once adding sets is open.
            </p>
          </section>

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
