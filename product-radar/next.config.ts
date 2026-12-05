import type { NextConfig } from "next";

/**
 * Security headers applied to every response. The Content-Security-Policy is
 * set per request in proxy.ts because it carries a fresh nonce.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  // Cache Components is intentionally disabled: almost every route of the
  // application depends on the signed-in user, and access to premium data must
  // be checked on each request. The previous (request-time) model keeps that
  // check simple and avoids any risk of caching private data.
  cacheComponents: false,
  poweredByHeader: false,
  output: "standalone",
  serverExternalPackages: ["pg"],
  experimental: {
    // CSV imports are capped at 1 MB; the margin covers multipart overhead.
    serverActions: { bodySizeLimit: "2mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
