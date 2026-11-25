import Link from "next/link";
import { requestPasswordResetAction } from "@/app/account/actions";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/features/accounts/components/action-form";
import { buildMetadata } from "@/lib/seo/metadata";
import { isMailEnabled } from "@/server/mail/mailer";

export const dynamic = "force-dynamic";
export const metadata = buildMetadata({
  title: "Reset your password",
  description: "Get a link to choose a new password.",
  path: "/forgot-password",
  noIndex: true,
});

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="Reset your password"
        description="We'll email you a link to choose a new password."
      />
      <div className="mt-8">
        {isMailEnabled() ? (
          <ActionForm
            action={requestPasswordResetAction}
            fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }]}
            submitLabel="Send the link"
          />
        ) : (
          <p className="max-w-[65ch] text-muted-foreground">
            Password reset by email isn&apos;t available yet. Write to us from the address you
            signed up with using the{" "}
            <Link href="/report" className="text-primary underline">
              contact form
            </Link>
            .
          </p>
        )}
      </div>
    </div>
  );
}
