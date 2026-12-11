import Image from "next/image";
import Link from "next/link";
import { CookieSettingsButton } from "@/components/analytics/cookie-bar";
import { mainNav } from "@/config/navigation";
import { siteConfig } from "@/config/site";

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-24 border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
        <div>
          <Image
            src="/brand/taleofmusic-logo-dark.png"
            alt={siteConfig.name}
            width={141}
            height={84}
            unoptimized
            className="h-12 w-auto"
          />
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">
            Tracklists of DJ sets from clubs and festivals around the world.
          </p>
        </div>

        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-x-10 gap-y-3 text-sm sm:grid-cols-3">
            {mainNav.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-muted-foreground hover:text-primary">
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 pb-10 text-sm text-muted-foreground sm:px-6">
        <span>
          © {year} {siteConfig.domain}
        </span>
        <nav aria-label="Legal" className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/terms" className="hover:text-primary">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-primary">
            Privacy
          </Link>
          <Link href="/report" className="hover:text-primary">
            Report a problem
          </Link>
          <CookieSettingsButton className="hover:text-primary" />
        </nav>
      </div>
    </footer>
  );
}
