"use client";
import { useState } from "react";
import { MyPageShell, type MySection } from "@/components/my-page-shell";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { ActionButton } from "@/components/ui/reference-controls";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { useRouter } from "@/lib/fixture-aware-router";
import { CompanyTeamAccess, useCompanyTeamSession } from "./company-team-access";

type Section = "company" | "documents" | "members" | "requests" | "positions" | "merge";
export function TeamPreviewLayout({ children, current, returnTo }: { children: React.ReactNode; current: Section; returnTo?: string }) {
  const path = returnTo ?? (current === "company" ? "/my" : current === "documents" ? "/my/documents" : current === "merge" ? "/my/company-merge" : "/my/team");
  return <CompanyTeamAccess returnTo={path}><Content current={current}>{children}</Content></CompanyTeamAccess>;
}
function Content({ children, current }: { children: React.ReactNode; current: Section }) {
  const router = useRouter();
  const { hasPermission } = useCompanyTeamSession();
  const { logout } = useAuthSession();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const visible: MySection[] = ["alerts", "settings"];
  if (hasPermission("COMPANY_INFORMATION_VIEW")) visible.push("company");
  if (hasPermission("COMPANY_MEMBER_LIST_VIEW")) visible.push("team");
  if (["COMPANY_MERGE_REQUEST", "COMPANY_MERGE_REVIEW", "COMPANY_APPEAL_SUBMIT"].some(hasPermission)) visible.push("merge");
  const section = ["members", "requests", "positions"].includes(current) ? "team" : current as MySection;
  return <MyPageShell current={section} visible={visible} onLogout={() => setConfirm(true)}><div data-team-section={current}>{children}</div>{confirm ? <ReferenceDialog title="로그아웃 할까요?" onClose={() => setConfirm(false)} footer={<><ActionButton tone="secondary" onClick={() => setConfirm(false)}>취소</ActionButton><ActionButton onClick={() => { void logout().then(() => { router.replace("/"); }).catch(() => setError("로그아웃하지 못했어요. 다시 시도해 주세요.")); }}>로그아웃</ActionButton></>}>로그아웃 후에도 언제든 다시 돌아올 수 있어요.{error ? <p role="alert">{error}</p> : null}</ReferenceDialog> : null}</MyPageShell>;
}
