"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

import { ButtonLink } from "@/components/ui/button";
import { getCurrentCompanyPermissions } from "@/data/company-team/client";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

export type CompanyTeamSession = {
  readonly accountId: number;
  readonly accessToken: string;
  readonly companyId: number;
  readonly permissionCodes: readonly string[];
  readonly refreshContext: () => Promise<void>;
  readonly hasPermission: (permissionCode: string) => boolean;
};

const CompanyTeamContext = createContext<CompanyTeamSession | null>(null);

export function CompanyTeamAccess({
  children,
  returnTo = "/my/team",
}: {
  readonly children: React.ReactNode;
  readonly returnTo?: string;
}) {
  const { authentication, status, refreshAuthentication } = useAuthSession();
  const accessToken = authentication?.accessToken ?? null;
  const companyId = authentication?.companyContext?.companyId ?? null;
  const [permissionCodes, setPermissionCodes] = useState<readonly string[]>([]);
  const [permissionStatus, setPermissionStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [permissionCompanyId, setPermissionCompanyId] = useState<number | null>(null);

  const loadPermissions = useCallback(async () => {
    if (!accessToken || companyId === null) return;
    try {
      const result = await getCurrentCompanyPermissions(accessToken, companyId);
      setPermissionCodes(result.permissionCodes);
      setPermissionStatus("ready");
      setPermissionCompanyId(companyId);
    } catch {
      setPermissionCodes([]);
      setPermissionStatus("error");
      setPermissionCompanyId(companyId);
    }
  }, [accessToken, companyId]);

  useEffect(() => {
    if (!accessToken || companyId === null) return;
    let active = true;
    void getCurrentCompanyPermissions(accessToken, companyId)
      .then((result) => {
        if (!active) return;
        setPermissionCodes(result.permissionCodes);
        setPermissionStatus("ready");
        setPermissionCompanyId(companyId);
      })
      .catch(() => {
        if (!active) return;
        setPermissionCodes([]);
        setPermissionStatus("error");
        setPermissionCompanyId(companyId);
      });
    return () => { active = false; };
  }, [accessToken, companyId]);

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
  if (permissionCompanyId !== companyId || permissionStatus === "idle" || permissionStatus === "loading") {
    return <CenteredState label="회사 권한을 확인하고 있어요." loading />;
  }
  if (permissionStatus === "error") {
    return (
      <CenteredState label="회사 권한을 확인하지 못했어요.">
        <button
          className="rounded-lg bg-primary-400 px-5 py-3 type-body-7 text-white"
          onClick={() => {
            setPermissionStatus("loading");
            setPermissionCompanyId(null);
            void loadPermissions();
          }}
          type="button"
        >
          다시 시도
        </button>
      </CenteredState>
    );
  }
  return (
    <CompanyTeamContext.Provider
      value={{
        accountId: authentication.account.id,
        accessToken: authentication.accessToken,
        companyId: authentication.companyContext.companyId,
        permissionCodes,
        refreshContext: async () => {
          const updated = await refreshAuthentication();
          if (updated.companyContext?.companyId === companyId) {
            const result = await getCurrentCompanyPermissions(updated.accessToken, companyId!);
            setPermissionCodes(result.permissionCodes);
          }
        },
        hasPermission: (permissionCode) => permissionCodes.includes(permissionCode),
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
