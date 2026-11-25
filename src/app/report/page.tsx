import { PageHeader } from "@/components/layout/page-header";
import { ReportForm } from "@/features/community/components/report-form";
import { buildMetadata } from "@/lib/seo/metadata";
import { legalConfig } from "@/config/legal";

export const metadata = buildMetadata({
  title: "Report a problem",
  description: "Report wrong information, copyright issues, personal data or abuse on a page.",
  path: "/report",
  noIndex: true,
});

type Props = { searchParams: Promise<{ page?: string | string[] }> };

export default async function ReportPage({ searchParams }: Props) {
  const { page } = await searchParams;
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="Report a problem"
        description="Tell us about wrong information, a copyright issue, personal data or abuse on a page. Every report is reviewed by a person."
      />
      {legalConfig.contactEmail ? (
        <p className="mt-6 max-w-[65ch] text-sm text-muted-foreground">
          You can also email{" "}
          <a
            href={`mailto:${legalConfig.contactEmail}`}
            className="font-semibold text-primary hover:underline"
          >
            {legalConfig.contactEmail}
          </a>
          .
        </p>
      ) : null}
      <ReportForm initialPage={typeof page === "string" ? page.slice(0, 500) : undefined} />
    </div>
  );
}
