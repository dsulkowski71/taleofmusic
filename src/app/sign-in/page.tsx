import { redirect } from "next/navigation";
import Link from "next/link";
import { requestSignInLinkAction } from "@/app/account/actions";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/features/accounts/components/action-form";
import { isMailEnabled } from "@/server/mail/mailer";
import { AuthForm } from "@/features/accounts/components/auth-form";
import { buildMetadata } from "@/lib/seo/metadata";
import { getCurrentUser } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Sign in",
  description:
    "Sign in to suggest track IDs and tracklist corrections and follow what happens to them.",
  path: "/sign-in",
  noIndex: true,
});

type Props = { searchParams: Promise<{ next?: string | string[] }> };

export default async function Page({ searchParams }: Props) {
  const { next } = await searchParams;
  const destination =
    typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : undefined;
  if (await getCurrentUser()) redirect((destination ?? "/account") as never);
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader
        title="Sign in"
        description="Sign in to suggest track IDs and tracklist corrections and follow what happens to them."
      />
      <AuthForm mode="sign-in" next={destination} />
      <p className="mt-6 text-sm">
        <Link href="/forgot-password" className="text-primary underline">
          Forgot your password?
        </Link>
      </p>
      {isMailEnabled() ? (
        <section
          aria-labelledby="link-heading"
          className="mt-12 max-w-md border-t border-border pt-8"
        >
          <h2 id="link-heading" className="text-lg font-bold">
            Or get a sign-in link by email
          </h2>
          <p className="mt-2 mb-4 text-sm text-muted-foreground">
            No password needed — the link works once, for 15 minutes.
          </p>
          <ActionForm
            action={requestSignInLinkAction}
            fields={[
              { name: "email", label: "Email for the link", type: "email", autoComplete: "email" },
            ]}
            submitLabel="Email me a link"
            variant="outline"
          />
        </section>
      ) : null}
    </div>
  );
}
