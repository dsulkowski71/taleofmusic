import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  changeEmailAction,
  changePasswordAction,
  updateProfileAction,
} from "@/app/account/actions";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm } from "@/features/accounts/components/action-form";
import { DeleteAccountForm } from "@/features/accounts/components/delete-account-form";
import { buildMetadata } from "@/lib/seo/metadata";
import { getCurrentUser } from "@/server/auth/session";
import { isMailEnabled } from "@/server/mail/mailer";

export const dynamic = "force-dynamic";
export const metadata = buildMetadata({
  title: "Account settings",
  description: "Your profile, password, email address and account.",
  path: "/account/settings",
  noIndex: true,
});

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="border-t border-border pt-8 first:border-t-0 first:pt-0"
    >
      <h2 id={id} className="mb-4 text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/account/settings" as never);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <p className="text-sm">
        <Link href="/account" className="text-muted-foreground hover:text-primary">
          ← Your account
        </Link>
      </p>
      <PageHeader title="Settings" description="Only you can see this page." />
      <div className="mt-10 max-w-3xl space-y-10">
        <Section id="profile-heading" title="Profile">
          <ActionForm
            action={updateProfileAction}
            fields={[
              {
                name: "displayName",
                label: "Display name",
                defaultValue: user.displayName,
                autoComplete: "nickname",
                maxLength: 40,
              },
              {
                name: "profilePublic",
                label: "Show my public profile",
                type: "checkbox",
                defaultChecked: user.profilePublic,
                hint: "Shows your display name and accepted contributions on a public page. Your email is never shown.",
              },
            ]}
            submitLabel="Save profile"
          />
          {user.profilePublic && user.profileSlug ? (
            <p className="mt-4 text-sm">
              Your public profile:{" "}
              <Link
                href={`/members/${user.profileSlug}` as Route}
                className="text-primary underline"
              >
                /members/{user.profileSlug}
              </Link>
            </p>
          ) : null}
        </Section>

        <Section id="password-heading" title="Password">
          <ActionForm
            action={changePasswordAction}
            fields={[
              {
                name: "currentPassword",
                label: "Current password",
                type: "password",
                autoComplete: "current-password",
                maxLength: 200,
              },
              {
                name: "newPassword",
                label: "New password",
                type: "password",
                autoComplete: "new-password",
                hint: "At least 10 characters.",
                maxLength: 200,
              },
            ]}
            submitLabel="Change password"
            resetOnSuccess
          />
        </Section>

        <Section id="email-heading" title="Email address">
          <p className="mb-4 text-sm text-muted-foreground">
            Now: <strong className="text-foreground">{user.email}</strong>
            {user.emailVerified ? " (confirmed)" : " (not confirmed yet)"}
          </p>
          {isMailEnabled() ? (
            <ActionForm
              action={changeEmailAction}
              fields={[
                {
                  name: "newEmail",
                  label: "New email address",
                  type: "email",
                  autoComplete: "email",
                },
                {
                  name: "password",
                  label: "Your password",
                  type: "password",
                  autoComplete: "current-password",
                  maxLength: 200,
                },
              ]}
              submitLabel="Send confirmation link"
              resetOnSuccess
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Changing the address will be possible once email is set up.
            </p>
          )}
        </Section>

        <Section id="delete-heading" title="Delete your account">
          <p className="mb-4 max-w-[65ch] text-sm text-muted-foreground">
            Your account, suggestions, votes and evidence are deleted for good. Corrections already
            accepted into tracklists stay, without your name. See the{" "}
            <Link href="/privacy" className="text-primary underline">
              privacy policy
            </Link>
            .
          </p>
          <DeleteAccountForm />
        </Section>
      </div>
    </div>
  );
}
