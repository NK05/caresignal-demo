import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Keep local synthetic-demo builds usable alongside other development work.
  experimental: { cpus: 1 },
};

export default nextConfig;

