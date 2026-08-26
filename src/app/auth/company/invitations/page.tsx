import type { Metadata } from "next";

import { CompanyInvitationAcceptance } from "@/features/company-onboarding/company-invitation-acceptance";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "회사 초대 확인", robots: noIndexRobots };

export default function CompanyInvitationPage() {
  return <CompanyInvitationAcceptance />;
}
