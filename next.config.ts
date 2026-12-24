import type { NextConfig } from "next";

const defaultPageExtensions = ["tsx", "ts", "jsx", "js"];
// `page.preview.tsx`처럼 끝나는 미리보기 경로는 개발 서버에서만 화면이 된다. 운영 빌드에는 경로도 묶음 JS도 생기지 않는다.
const previewPageExtensions = process.env.NODE_ENV === "development" ? ["preview.tsx", "preview.ts"] : [];

const nextConfig: NextConfig = {
  // 이 버전의 `next dev`는 AGENTS.md에 자기 문구를 써넣는다. 이 저장소의 규칙 파일은 사람이 관리하므로 끈다.
  agentRules: false,
  experimental: { agentUpgrade: false },
  devIndicators: false,
  // 서버 컨테이너에 node_modules 전체 대신 실행에 필요한 파일만 담는다(Dockerfile).
  output: "standalone",
  // 응답에 프레임워크 이름을 알리지 않는다.
  poweredByHeader: false,
  allowedDevOrigins: ["local.mate-bid.com", "127.0.0.1"],
  pageExtensions: [...previewPageExtensions, ...defaultPageExtensions],
};

export default nextConfig;
