/** @type {import('next').NextConfig} */
const nextConfig = {
  // Standalone server bundle — used by the Windows demo installer (installer/).
  output: "standalone",
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  // Browser security headers on every page. The app is never framed (the store app loads it as the
  // top-level page, not in an iframe), so framing is refused to stop clickjacking. Camera (QR scan)
  // and location (runner GPS) stay available to the site itself only.
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(), payment=(self)" },
      ],
    }];
  },
};
export default nextConfig;
