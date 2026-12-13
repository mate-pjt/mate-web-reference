import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { CompanyProfileController } from "@/features/company-profile/company-profile-controller";
import { CompanyEditorPage } from "@/features/company-profile/company-editor-page";

export default function CompanyInformationPage() {
  return <CompanyTeamAccess returnTo="/my/company/edit"><CompanyEditorPage><CompanyProfileController view="edit" /></CompanyEditorPage></CompanyTeamAccess>;
}
