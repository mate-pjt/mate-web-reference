import type { NextConfig } from "next";

const defaultPageExtensions = ["tsx", "ts", "jsx", "js"];
// `page.preview.tsx`처럼 끝나는 미리보기 경로는 개발 서버에서만 화면이 된다. 운영 빌드에는 경로도 묶음 JS도 생기지 않는다.
const previewPageExtensions = process.env.NODE_ENV === "development" ? ["preview.tsx", "preview.ts"] : [];

const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: ["local.mate-bid.com", "127.0.0.1"],
  pageExtensions: [...previewPageExtensions, ...defaultPageExtensions],
};

export default nextConfig;
