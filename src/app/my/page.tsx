import type { Metadata } from "next";
import { CompanyBasicProfile } from "@/features/company-profile/company-basic-profile";
import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = {
  title: "마이페이지",
  description: "Mate 사용자 개인화 영역입니다.",
  robots: noIndexRobots,
};

export default function MyPage() {
  return (
    <TeamPreviewLayout current="company">
      <CompanyTeamAccess>
        <CompanyBasicProfile />
      </CompanyTeamAccess>
    </TeamPreviewLayout>
  );
}
