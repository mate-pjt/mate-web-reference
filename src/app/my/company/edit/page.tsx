import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { CompanyProfileController } from "@/features/company-profile/company-profile-controller";
import { CompanySubpage } from "@/features/company-profile/company-subpage";
export default function CompanyInformationPage() {
  return <CompanyTeamAccess returnTo="/my/company/edit"><CompanySubpage breadcrumbs={[{ label: "마이페이지", href: "/my" }, { label: "회사 정보 관리", href: "/my/company" }, { label: "직접 편집" }]}><div className="rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]"><CompanyProfileController view="edit" /></div></CompanySubpage></CompanyTeamAccess>;
}
