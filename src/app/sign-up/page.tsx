import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { AuthForm } from "@/features/accounts/components/auth-form";
import { buildMetadata } from "@/lib/seo/metadata";
import { getCurrentUser } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Create an account",
  description:
    "An account lets you suggest track IDs and tracklist corrections and follow what moderators decide.",
  path: "/sign-up",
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
        title="Create an account"
        description="An account lets you suggest track IDs and tracklist corrections and follow what moderators decide."
      />
      <AuthForm mode="sign-up" next={destination} />
    </div>
  );
}
