import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { CookieBar } from "@/components/analytics/cookie-bar";
import { GoogleTagBody, GoogleTagHead } from "@/components/analytics/google-tag";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { siteConfig } from "@/config/site";
import { PlayerProvider } from "@/features/player/player";
import { PlaylistBar } from "@/features/playlist/playlist-bar";
import { PlaylistProvider } from "@/features/playlist/playlist";
import "./globals.css";

// One family, three widths: normal for reading, wide (125%) for headlines, narrow (62%) for
// the tall poster lines on the home page.
const archivo = Archivo({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  // No brand template: SEO titles never contain the brand name.
  title: siteConfig.defaultTitle,
  description: siteConfig.description,
  applicationName: siteConfig.name,
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    locale: siteConfig.locale,
  },
};

export const viewport: Viewport = {
  themeColor: "#edeef2",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={archivo.variable}>
      <head>
        <GoogleTagHead />
      </head>
      <body className="flex min-h-dvh flex-col font-sans">
        <GoogleTagBody />
        <a
          href="#main-content"
          className="sr-only rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50"
        >
          Skip to content
        </a>
        <PlayerProvider>
          <PlaylistProvider>
            <SiteHeader />
            <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
              {children}
            </main>
            <SiteFooter />
            <PlaylistBar />
            <CookieBar />
          </PlaylistProvider>
        </PlayerProvider>
      </body>
    </html>
  );
}
