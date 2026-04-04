import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@careprep/shared", "@careprep/ui"],
  output: "standalone",
};

export default nextConfig;
