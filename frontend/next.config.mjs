import { networkInterfaces } from "node:os";

const useDemoProxy = process.env.NEXT_PUBLIC_API_BASE_URL === "/api";
const tunnelHost = process.env.LASTMILE_TUNNEL_HOST;
const devOrigins = [
  ...Object.values(networkInterfaces())
    .flat()
    .filter((address) => address?.family === "IPv4")
    .map((address) => address.address),
  ...(tunnelHost ? [tunnelHost] : []),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  allowedDevOrigins: useDemoProxy || tunnelHost || process.env.LASTMILE_API_PROXY_ORIGIN ? devOrigins : undefined,
  async rewrites() {
    // V2 share mode (main.py --share): the browser calls /lastmile-api/* on the app's own
    // origin and Next.js forwards it to the FastAPI backend, so one public tunnel is enough.
    const v2Origin = process.env.LASTMILE_API_PROXY_ORIGIN;
    if (v2Origin) {
      return [{ source: "/lastmile-api/:path*", destination: `${v2Origin}/:path*` }];
    }
    if (!useDemoProxy) return [];

    const origin = process.env.LASTMILE_DEMO_API_ORIGIN ?? "http://127.0.0.1:8000";
    return [
      { source: "/api/health", destination: `${origin}/health` },
      { source: "/api/demo/v1.0/reset", destination: `${origin}/demo/v1.0/reset` },
      ...["users", "logistics", "financial", "gamification", "assistant"].map((service) => ({
        source: `/api/${service}/v1.0/:path*`,
        destination: `${origin}/${service}/v1.0/:path*`,
      })),
    ];
  },
};

export default nextConfig;
