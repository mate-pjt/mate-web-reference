"use client";
import type { ReactNode } from "react";
import { CompanyProfileController } from "@/features/company-profile/company-profile-controller";
import { CompanySubpage } from "@/features/company-profile/company-subpage";
import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { TeamSectionTabs } from "@/features/team-preview/team-section-tabs";
import { TeamMembersConnected } from "@/features/team-preview/team-members-preview";
import { TeamJoinRequests } from "@/features/team-preview/team-join-requests";
import { PositionManagementConnected } from "@/features/team-preview/position-management-preview";
import { MemberPermissionPreviewConnected } from "@/features/team-preview/member-permission-preview";
import { TeamMembershipRequestReviewConnected } from "@/features/team-preview/team-membership-request-review";
import { MembershipChangeAccess } from "@/features/team-preview/membership-change-requests";
import { CompanyDocumentBox } from "@/features/company-documents/company-document-box";
import { CompanyDocumentDetail } from "@/features/company-documents/company-document-detail";
import { CurrentCompanyMergeCaseAccess } from "@/features/company-merge/current-company-merge-case";
import { CompanyMergeCaseAccess } from "@/features/company-merge/company-merge-case-client";
import { CompanyOnboardingStart } from "@/features/company-onboarding/company-onboarding-start";
import { CompanyOnboardingShell } from "@/features/company-onboarding/company-onboarding-shell";
import { CompanyOptionCard } from "@/features/company-onboarding/company-option-card";
import { BusinessNumberRegistrationAccess } from "@/features/company-onboarding/business-number-registration-client";
import { CompanyDocumentRegistrationAccess } from "@/features/company-onboarding/company-document-registration-client";
import { PendingDocumentRouteGuard } from "@/features/company-onboarding/pending-document-route-guard-client";
import { CompanyMembershipApplicationAccess } from "@/features/company-onboarding/company-membership-application-client";
import { CompanyInvitationAcceptance } from "@/features/company-onboarding/company-invitation-acceptance";
import { companyFixtureIds } from "./company";

/** Mirrors live page composition. Auth/realtime/transport are provided by the parent preview boundary. */
export function LiveCompanyFixtureView({ screen, scenario }: { screen: string; scenario: string }): ReactNode | null {
  const route = new URL(screen.startsWith("/") ? screen : `/${screen}`, "https://preview.invalid");
  const path = route.pathname;
  if (path === "/my") return <TeamPreviewLayout current="company"><div className="space-y-8"><CompanyProfileController /></div></TeamPreviewLayout>;
  if (path === "/my/company" || path === "/my/company/edit") {
    const edit = path.endsWith("/edit");
    return <CompanyTeamAccess returnTo={path}><CompanySubpage breadcrumbs={[{ label: "마이페이지", href: "/my" }, { label: "회사 정보 관리", ...(edit ? { href: "/my/company" } : {}) }, ...(edit ? [{ label: "직접 편집" }] : [])]}><div className="rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]"><CompanyProfileController view={edit ? "edit" : "detail"} /></div></CompanySubpage></CompanyTeamAccess>;
  }
  if (path === "/my/documents" || path === "/my/company-documents") return <CompanyTeamAccess returnTo="/my/documents"><CompanySubpage breadcrumbs={[{ label: "마이페이지", href: "/my" }, { label: "서류함" }]}><CompanyDocumentBox deleted={route.searchParams.get("deleted") === "1"} /></CompanySubpage></CompanyTeamAccess>;
  if (path.startsWith("/my/documents/")) return <CompanyTeamAccess returnTo={path}><CompanySubpage breadcrumbs={[{ label: "마이페이지", href: "/my" }, { label: "서류함", href: "/my/documents" }, { label: "사업자등록증명서" }]}><CompanyDocumentDetail documentId={path.split("/").at(-1) || companyFixtureIds.documentId} initialReplace={route.searchParams.get("replace") === "1" || scenario === "document-replace"} /></CompanySubpage></CompanyTeamAccess>;
  if (path === "/my/team") return <TeamPreviewLayout current="members"><TeamSectionTabs current="members" /><TeamMembersConnected /></TeamPreviewLayout>;
  if (path === "/my/team/requests") return <TeamPreviewLayout current="requests"><TeamSectionTabs current="requests" /><TeamJoinRequests /></TeamPreviewLayout>;
  if (path === "/my/team/positions") return <TeamPreviewLayout current="positions"><TeamSectionTabs current="positions" /><PositionManagementConnected /></TeamPreviewLayout>;
  if (path === "/my/team/change-requests") return <MembershipChangeAccess />;
  if (/^\/my\/team\/change-requests\/\d+$/.test(path)) return <MembershipChangeAccess requestId={Number(path.split("/").at(-1))} />;
  if (/^\/my\/team\/members\/\d+$/.test(path)) return <CompanyTeamAccess returnTo={path}><MemberPermissionPreviewConnected memberId={Number(path.split("/").at(-1))} fullPage /></CompanyTeamAccess>;
  if (/^\/my\/team\/requests\/\d+$/.test(path)) return <TeamPreviewLayout current="requests" returnTo={path}><TeamSectionTabs current="requests" /><TeamMembershipRequestReviewConnected requestId={Number(path.split("/").at(-1))} /></TeamPreviewLayout>;
  if (path === "/my/company-merge") return <TeamPreviewLayout current="merge"><CurrentCompanyMergeCaseAccess /></TeamPreviewLayout>;
  if (/^\/my\/company-merge\/\d+$/.test(path)) return <TeamPreviewLayout current="merge" returnTo={path}><CompanyMergeCaseAccess caseId={Number(path.split("/").at(-1))} companyId={Number(route.searchParams.get("companyId") ?? companyFixtureIds.companyId)} /></TeamPreviewLayout>;
  if (path === "/auth/company") return <CompanyOnboardingStart />;
  if (path === "/auth/company/register") return <PendingDocumentRouteGuard><CompanyOnboardingShell backHref="/auth/company" title={"우리 회사를\n어떤 방법으로 등록할까요?"}><div className="grid grid-cols-2 gap-4"><CompanyOptionCard description={"사업자등록증명을 확인하고\n인증 회사로 등록해요!"} href="/auth/company/register/document" iconSrc="/icon/figma/documents.png" recommended title="사업자등록증명서로 등록하기" /><CompanyOptionCard description={"회사 정보를 먼저 확인한 뒤,\n미인증 회사로 등록해요!"} href="/auth/company/register/business-number" iconSrc="/icon/figma/company-number.png" title="사업자등록번호로 조회하기" /></div></CompanyOnboardingShell></PendingDocumentRouteGuard>;
  if (path === "/auth/company/register/document") return <CompanyOnboardingShell backHref="/auth/company/register" hideBackWhenDocumentPending title={"사업자등록증명서 한 장만 올리면\n회사 정보와 실적까지 한 번에 채워줘요!"}><CompanyDocumentRegistrationAccess /></CompanyOnboardingShell>;
  if (path === "/auth/company/register/business-number") return <PendingDocumentRouteGuard><CompanyOnboardingShell backHref="/auth/company/register" title={"우리 회사를\n사업자등록번호로 조회 해볼까요?"}><BusinessNumberRegistrationAccess /></CompanyOnboardingShell></PendingDocumentRouteGuard>;
  if (path === "/auth/company/find") return <CompanyOnboardingShell backHref="/auth/company" title={"이미 등록된 회사가 있다면\n소속 신청해 볼까요?"}><CompanyMembershipApplicationAccess /></CompanyOnboardingShell>;
  if (path === "/auth/company/invitations") return <CompanyInvitationAcceptance />;
  return null;
}
