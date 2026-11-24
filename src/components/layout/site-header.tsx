import { AudioLines } from "lucide-react";
import Link from "next/link";
import { siteConfig } from "@/config/site";

export function SiteHeader() {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-16 max-w-6xl items-center px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 text-lg font-bold tracking-tight"
          aria-label={`${siteConfig.name} home`}
        >
          <AudioLines className="size-6 text-primary" aria-hidden="true" />
          <span>
            TALEOF<span className="text-primary">MUSIC</span>
          </span>
        </Link>
      </div>
    </header>
  );
}
