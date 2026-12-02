import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable React strict mode for development
  reactStrictMode: true,

  // Image optimization configuration
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },

  // Environment variables available on the client
  env: {
    NEXT_PUBLIC_APP_URL:
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  },

  // Send browser API calls through this Next app to avoid cross-origin issues.
  async rewrites() {
    const apiBaseUrl =
      process.env.NEXT_PUBLIC_API_URL ||
      (process.env.NODE_ENV === "development"
        ? "http://localhost:4000/api/v1"
        : "");
    if (!apiBaseUrl) return [];

    return [
      {
        source: "/api/backend/:path*",
        destination: `${apiBaseUrl.replace(/\/+$/, "")}/:path*`,
      },
    ];
  },

  // Enable experimental features
  experimental: {
    // Optimize package imports
    optimizePackageImports: [
      "lucide-react",
      "@icons-pack/react-simple-icons",
      "recharts",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-tabs",
      "@radix-ui/react-tooltip",
      "@radix-ui/react-toast",
      "@radix-ui/react-select",
      "@radix-ui/react-progress",
      "@radix-ui/react-avatar",
    ],
  },
};

export default nextConfig;
