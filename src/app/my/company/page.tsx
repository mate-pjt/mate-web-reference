import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { CompanyProfileController } from "@/features/company-profile/company-profile-controller";
import { CompanySubpage } from "@/features/company-profile/company-subpage";
export default function CompanyInformationPage() {
  return <CompanyTeamAccess returnTo="/my/company"><CompanySubpage breadcrumbs={[{ label: "마이페이지", href: "/my" }, { label: "회사 정보 관리" }]}><div className="rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]"><CompanyProfileController view="detail" /></div></CompanySubpage></CompanyTeamAccess>;
}
