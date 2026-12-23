import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Permet d'ouvrir le site depuis un téléphone du même réseau pendant le développement.
  allowedDevOrigins: ["192.168.*.*", "172.*.*.*", "10.*.*.*"],
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
