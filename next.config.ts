import type { NextConfig } from "next";
import { BUILDS, staticApkPath } from "./src/data/releases";

// Scripts, styles, images and fonts are all served by this site. The only
// cross-origin requests are the admin console and account deletion calling the
// project's Supabase API. Next's own inline bootstrap needs 'unsafe-inline';
// a nonce would force every static page to render per request.
const DEVELOPMENT = process.env.NODE_ENV === "development";
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${DEVELOPMENT ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' https://xmyksnpupebxkskydkes.supabase.co${DEVELOPMENT ? " ws:" : ""}`,
  "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  // The public site's CSS is small: deliver it with HTML for cold mobile loads.
  // Next 16.3.8 pins this experimental behavior; test client navigation as well.
  experimental: { inlineCss: true },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        ...(process.env.VERCEL_ENV === "preview" ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "no-referrer" },
        // The site never asks for device features; deny them to any injected or embedded script.
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
      ],
    }, ...BUILDS.flatMap((build) => {
      const source = staticApkPath(build);
      return source ? [{ source, headers: [
        { key: "Content-Type", value: "application/vnd.android.package-archive" },
        { key: "Content-Disposition", value: `attachment; filename="${build.file}"` },
        { key: "Cache-Control", value: "public, max-age=31536000, immutable, no-transform" },
      ] }] : [];
    })];
  },
  images: {
    // The heavily shaded hero backdrop needs fewer bytes than gameplay captures.
    qualities: [35, 75],
    // 匯入清單的內容 hash 會放在 query，更新素材時避開舊圖片快取。
    localPatterns: [{ pathname: "/media/**" }, { pathname: "/apple-icon.png", search: "" }],
  },
};

export default nextConfig;
