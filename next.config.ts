import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  distDir: process.env.NEXT_DIST_DIR || ".next",
  output: process.env.NEXT_PUBLIC_REMOTE === "1" ? "standalone" : undefined,
};

export default nextConfig;
