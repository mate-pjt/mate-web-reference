import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 이 버전의 `next dev`는 AGENTS.md에 자기 문구를 써넣는다. 이 저장소의 규칙 파일은 사람이 관리하므로 끈다.
  agentRules: false,
  experimental: { agentUpgrade: false },
  devIndicators: false,
  allowedDevOrigins: ["local.mate-bid.com", "127.0.0.1"],
};

export default nextConfig;
