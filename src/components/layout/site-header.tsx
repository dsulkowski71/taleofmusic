import { Search, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { MainNav } from "@/components/layout/main-nav";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";

export function SiteHeader() {
  return (
    <header className="relative border-b border-border">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="mr-auto rounded-sm" aria-label={`${siteConfig.name} home`}>
          <Image
            src="/brand/taleofmusic-logo-light.png"
            alt=""
            width={141}
            height={84}
            priority
            unoptimized
            className="h-12 w-auto"
          />
        </Link>

        <MainNav />

        <Button asChild variant="ghost" size="icon">
          <Link href="/search" aria-label="Search">
            <Search className="size-5" aria-hidden="true" />
          </Link>
        </Button>
        <Button asChild variant="ghost" size="icon">
          <Link href="/account" aria-label="Your account">
            <UserRound className="size-5" aria-hidden="true" />
          </Link>
        </Button>

        <MobileNav />
      </div>
    </header>
  );
}
