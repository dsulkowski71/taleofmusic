import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isAppError } from "@/lib/errors";
import { requireAdmin } from "@/server/admin/require-admin";

export const metadata: Metadata = {
  title: "Editor",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  try {
    await requireAdmin();
  } catch (error) {
    // Signed in with an account that isn't an editor (or the password wasn't asked for yet):
    // ask for the editor password instead of hiding the panel.
    if (isAppError(error)) redirect("/admin?login=1");
    throw error;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
      <nav
        aria-label="Editor"
        className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border pb-4 text-sm"
      >
        <span className="rounded-sm bg-primary px-2 py-0.5 font-bold text-primary-foreground">
          Editor
        </span>
        <Link href="/admin" className="font-medium hover:text-primary">
          Dashboard
        </Link>
        <Link href="/admin/sets" className="font-medium hover:text-primary">
          DJ sets
        </Link>
        <Link href="/admin/sets/new" className="font-medium hover:text-primary">
          Add a set
        </Link>
        <Link href="/admin/artists" className="font-medium hover:text-primary">
          Artists
        </Link>
        <Link href="/admin/tracks" className="font-medium hover:text-primary">
          Tracks
        </Link>
        <Link href="/admin/festivals" className="font-medium hover:text-primary">
          Festivals
        </Link>
        <Link href="/admin/events" className="font-medium hover:text-primary">
          Events
        </Link>
        <Link href="/admin/venues" className="font-medium hover:text-primary">
          Venues
        </Link>
        <Link href="/admin/news" className="font-medium hover:text-primary">
          News
        </Link>
        <Link href="/admin/review" className="font-medium hover:text-primary">
          Review
        </Link>
        <Link href="/admin/moderation" className="font-medium hover:text-primary">
          Moderation
        </Link>
        <Link href="/admin/discovery" className="font-medium hover:text-primary">
          Find sets
        </Link>
        <Link href="/admin/media-links" className="font-medium hover:text-primary">
          Media links
        </Link>
        <Link href="/admin/system" className="font-medium hover:text-primary">
          System
        </Link>
        <Link href="/admin/reports" className="font-medium hover:text-primary">
          Reports
        </Link>
        <Link href="/admin/users" className="font-medium hover:text-primary">
          Members
        </Link>
        <Link href="/admin/audit" className="font-medium hover:text-primary">
          Audit log
        </Link>
      </nav>
      {children}
    </div>
  );
}
