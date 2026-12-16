import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
  ...(process.env.GITHUB_PAGES === "true" && { output: "export", images: { unoptimized: true } }),
};

export default nextConfig;
