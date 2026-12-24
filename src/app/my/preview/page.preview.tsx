import type { Metadata } from "next";

import { CompanyProfilePreview } from "@/features/company-profile/company-profile-preview";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = {
  title: "회사 정보 미리보기",
  description: "MAT-161 회사 정보 화면을 로그인 없이 확인하는 임시 미리보기입니다.",
  robots: noIndexRobots,
};

export default function CompanyProfilePreviewPage() {
  return <CompanyProfilePreview />;
}
