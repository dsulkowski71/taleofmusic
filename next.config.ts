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

const nextConfig: NextConfig = {
  // Self-contained Node.js server in .next/standalone — runs on SEOHOST (DirectAdmin + Node.js)
  // without Vercel, Docker or root access.
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: true,
  images: {
    formats: ["image/avif", "image/webp"],
    // Remote image hosts (artist photos, event posters) will be whitelisted here when needed.
    remotePatterns: [],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
