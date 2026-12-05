import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: ["local.mate-bid.com", "127.0.0.1"],
};

export default nextConfig;
