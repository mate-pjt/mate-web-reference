"use client";

import { createContext, useContext } from "react";

import { ButtonLink } from "@/components/ui/button";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

export type CompanyTeamSession = {
  readonly accountId: number;
  readonly accessToken: string;
  readonly companyId: number;
};

const CompanyTeamContext = createContext<CompanyTeamSession | null>(null);

export function CompanyTeamAccess({
  children,
  returnTo = "/my/team",
}: {
  readonly children: React.ReactNode;
  readonly returnTo?: string;
}) {
  const { authentication, status } = useAuthSession();

  if (status === "loading") {
    return <CenteredState label="로그인과 회사 소속을 확인하고 있어요." loading />;
  }
  if (status !== "authenticated" || !authentication) {
    return (
      <CenteredState label="회사 관리 화면을 보려면 Google 로그인이 필요해요.">
        <ButtonLink href={`/auth?returnTo=${encodeURIComponent(returnTo)}`} size="lg">Google 로그인</ButtonLink>
      </CenteredState>
    );
  }
  if (!authentication.companyContext) {
    return (
      <CenteredState label="먼저 회사를 등록하거나 기존 회사에 소속을 신청해 주세요.">
        <ButtonLink href="/auth/company" size="lg">회사 연결하기</ButtonLink>
      </CenteredState>
    );
  }
  return (
    <CompanyTeamContext.Provider
      value={{
        accountId: authentication.account.id,
        accessToken: authentication.accessToken,
        companyId: authentication.companyContext.companyId,
      }}
    >
      {children}
    </CompanyTeamContext.Provider>
  );
}

export function useCompanyTeamSession(): CompanyTeamSession {
  const session = useContext(CompanyTeamContext);
  if (!session) {
    throw new Error("useCompanyTeamSession must be used inside CompanyTeamAccess");
  }
  return session;
}

function CenteredState({
  children,
  label,
  loading = false,
}: {
  readonly children?: React.ReactNode;
  readonly label: string;
  readonly loading?: boolean;
}) {
  return (
    <div className="rounded-xl bg-grayscale-50 px-6 py-10 text-center">
      {loading ? (
        <span aria-hidden className="mx-auto mb-4 block size-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" />
      ) : null}
      <p className="type-body-8 text-grayscale-600">{label}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  );
}
