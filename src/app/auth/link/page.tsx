import Link from "next/link";
import { openLinkAction } from "@/app/account/actions";
import { PageHeader } from "@/components/layout/page-header";
import { ActionForm, type ActionField } from "@/features/accounts/components/action-form";
import { buildMetadata } from "@/lib/seo/metadata";
import { isDatabaseConfigured } from "@/config/env.server";
import { peekToken, type TokenPurpose } from "@/server/auth/email-tokens";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";
export const metadata = buildMetadata({
  title: "Continue",
  description: "Finish signing in or confirming your email address.",
  path: "/auth/link",
  noIndex: true,
});

const copy: Record<TokenPurpose, { title: string; description: string; button: string }> = {
  sign_in: {
    title: "Sign in",
    description: "Press the button to sign in on this device.",
    button: "Sign in",
  },
  verify_email: {
    title: "Confirm your email",
    description: "Press the button to confirm your email address.",
    button: "Confirm my email",
  },
  reset_password: {
    title: "Choose a new password",
    description: "You'll be signed in, and other devices will be signed out.",
    button: "Save new password",
  },
  change_email: {
    title: "Confirm your new email",
    description: "Press the button to use this address for your account.",
    button: "Confirm new email",
  },
};

type Props = { searchParams: Promise<{ purpose?: string; token?: string }> };

/** Landing page of an email link. Nothing happens until the button is pressed. */
export default async function AuthLinkPage({ searchParams }: Props) {
  const { purpose = "", token = "" } = await searchParams;
  const known = purpose in copy ? (purpose as TokenPurpose) : null;
  const valid = known && isDatabaseConfigured() ? await peekToken(getDb(), token, known) : null;

  if (!known || !valid) {
    return (
      <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
        <PageHeader
          title="This link doesn't work any more"
          description="Links work once and only for a limited time."
        />
        <p className="mt-6">
          <Link href="/sign-in" className="text-primary underline">
            Sign in
          </Link>{" "}
          or ask for a new link.
        </p>
      </div>
    );
  }
  const text = copy[known];
  const fields: ActionField[] =
    known === "reset_password"
      ? [
          {
            name: "newPassword",
            label: "New password",
            type: "password",
            autoComplete: "new-password",
            hint: "At least 10 characters.",
            maxLength: 200,
          },
        ]
      : [];
  return (
    <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <PageHeader title={text.title} description={text.description} />
      <div className="mt-8">
        <ActionForm
          action={openLinkAction}
          hidden={{ purpose: known, token }}
          fields={fields}
          submitLabel={text.button}
        />
      </div>
    </div>
  );
}
