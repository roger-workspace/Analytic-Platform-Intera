import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  logging: {
    incomingRequests: {
      ignore: [/api\/download/, /api\/(ga4|live)\/callback/],
    },
  },
  poweredByHeader: false,
  serverExternalPackages: ["exceljs", "pg", "pdf-lib"],
  turbopack: { root: process.cwd() },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};
export default config;
