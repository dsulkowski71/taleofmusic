import { Flag } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { ReportActions } from "@/features/community/components/report-actions";
import { reportReasonLabels } from "@/features/community/report-schema";
import { requireAdmin } from "@/server/admin/require-admin";
import { listReports } from "@/server/community/reports";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const dateTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export default async function AdminReportsPage() {
  await requireAdmin();
  if (!isDatabaseConfigured()) {
    return (
      <ErrorState
        asPageTitle
        title="The database isn't connected"
        description="Set DATABASE_URL on the server."
      />
    );
  }
  const reports = await listReports(getDb(), "open");
  return (
    <>
      <PageHeader
        title="Reports"
        description="Notices from visitors about pages: copyright, wrong information, personal data, abuse. Handle copyright and personal-data notices first."
      />
      {reports.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={Flag}
          title="No open reports"
          description="New reports from /report appear here."
        />
      ) : (
        <ul
          aria-label="Open reports"
          className="mt-8 divide-y divide-border border-y border-border"
        >
          {reports.map((report) => (
            <li key={report.id} className="py-5">
              <p className="text-xs font-semibold text-muted-foreground">
                {reportReasonLabels[report.reason]} · {dateTime.format(report.createdAt)} UTC
              </p>
              <p className="mt-1">
                <Link
                  href={report.pagePath as Route}
                  className="font-semibold text-primary hover:underline"
                >
                  {report.pagePath}
                </Link>
              </p>
              <p className="mt-2 max-w-[70ch] text-sm whitespace-pre-line">{report.details}</p>
              {report.reporterName || report.contactEmail ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  From {report.reporterName ?? "—"}
                  {report.contactEmail ? (
                    <>
                      {" "}
                      ·{" "}
                      <a href={`mailto:${report.contactEmail}`} className="hover:text-primary">
                        {report.contactEmail}
                      </a>
                    </>
                  ) : null}
                </p>
              ) : null}
              <ReportActions reportId={report.id} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
