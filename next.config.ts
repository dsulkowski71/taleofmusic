import type { NextConfig } from "next";

/**
 * Security headers applied to every response.
 * A full Content-Security-Policy will be added once third-party scripts
 * (analytics, ads, embeds) are known — a wrong CSP breaks Next.js hydration.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

/** The one public address. "www." and other spellings redirect to it (one URL per page for search engines). */
const siteHost = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://taleofmusic.com").host;
const wwwRedirects = siteHost.startsWith("www.")
  ? []
  : [
      {
        source: "/:path*",
        has: [{ type: "host" as const, value: `www.${siteHost}` }],
        destination: `https://${siteHost}/:path*`,
        permanent: true,
      },
    ];

const nextConfig: NextConfig = {
  // Self-contained Node.js server in .next/standalone — runs on SEOHOST (DirectAdmin + Node.js)
  // without Vercel, Docker or root access.
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: true,
  experimental: {
    // The stylesheet goes into the HTML instead of a separate, render-blocking request.
    inlineCss: true,
    // News pictures are uploaded through a form (up to 5 MB each).
    serverActions: { bodySizeLimit: "12mb" },
  },
  images: {
    // No resizing on the server: the shared hosting allows only a few threads per account, and
    // the image optimiser (sharp/libvips) used them all up under search-engine crawling, which
    // took the whole app down. Thumbnails come straight from YouTube in the needed size.
    unoptimized: true,
    formats: ["image/avif", "image/webp"],
    // Remote image hosts (artist photos, event posters) will be whitelisted here when needed.
    remotePatterns: [],
  },
  async redirects() {
    // /discover was an empty placeholder; its job is done by the home page and /sets.
    return [
      ...wwwRedirects,
      { source: "/discover", destination: "/sets", permanent: true },
      // An article from the old site, still known to Google.
      { source: "/top-edm-events-in-europe-2026", destination: "/festivals", permanent: true },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
