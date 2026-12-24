import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // 서버 컨테이너에 node_modules 전체 대신 실행에 필요한 파일만 담는다(Dockerfile).
  output: "standalone",
  // 응답에 프레임워크 이름을 알리지 않는다.
  poweredByHeader: false,
  allowedDevOrigins: ["local.mate-bid.com", "127.0.0.1"],
};

export default nextConfig;
