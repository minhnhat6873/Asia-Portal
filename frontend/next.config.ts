import type { NextConfig } from "next";

const backendApiUrl = (
  process.env.BACKEND_API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:4000"
).replace(/\/$/, "");

const isDev = process.env.NODE_ENV === "development";

/**
 * Content-Security-Policy: what the browser may load on our pages (guide:
 * node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md, "Without Nonces").
 * - Images: any https address, because a post may show an image inserted by URL.
 * - The rich-text editor (TinyMCE) loads from Tiny Cloud.
 * - Videos: the YouTube video on "Giới thiệu"; frames also our own pages (email signature).
 * - frame-ancestors 'self': other sites cannot show our pages inside a frame (clickjacking).
 * - Development also allows eval (React debugging) and plain http (localhost).
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://cdn.tiny.cloud${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://cdn.tiny.cloud",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://cdn.tiny.cloud",
  "media-src 'self' blob: https://res.cloudinary.com",
  "connect-src 'self' https://*.tiny.cloud",
  "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  // Older browsers that do not read frame-ancestors.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Location is used by "Đặt xe" (current position); the rest is never needed.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=()" },
];
// HSTS (always https) is sent by nginx: deploy/nginx/asia-portal-https.conf.

const nextConfig: NextConfig = {
  devIndicators: false,
  output: process.env.NEXT_OUTPUT_STANDALONE === "true" ? "standalone" : undefined,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return [
      // Old bookmarks also pass through backend auth; no public copy remains.
      {
        source: "/Mau_nhap_nhan_vien_AsiaPortal.xlsx",
        destination: `${backendApiUrl}/admin/resources/employee-template`,
      },
      {
        source: "/assets/email-signature/Chu_ky_email_AChau.html",
        destination: `${backendApiUrl}/user/resources/email-signature`,
      },
      {
        source: "/backend-api/:path*",
        destination: `${backendApiUrl}/:path*`,
      },
    ];
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "api.dicebear.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
};

export default nextConfig;
