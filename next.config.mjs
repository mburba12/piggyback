/** @type {import('next').NextConfig} */
const nextConfig = {
  // Standalone server bundle — used by the Windows demo installer (installer/).
  output: "standalone",
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
};
export default nextConfig;
