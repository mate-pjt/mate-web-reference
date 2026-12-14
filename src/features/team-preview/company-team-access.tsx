"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

import { ButtonLink } from "@/components/ui/button";
import { CompanyMembershipApiError, getMyCompanyMembershipRequest } from "@/data/company-membership/client";
import { useRouter } from "@/lib/fixture-aware-router";
import { getCurrentCompanyPermissions } from "@/data/company-team/client";
import Image from "@/components/ui/figma-image";
import { CompanyOnboardingNavigation } from "@/features/company-onboarding/company-onboarding-navigation";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

export type CompanyTeamSession = {
  readonly accountId: number;
  readonly accessToken: string;
  readonly companyId: number;
  readonly permissionCodes: readonly string[];
  readonly memberCountRevision: number;
  readonly refreshMemberCount: () => void;
  readonly refreshContext: () => Promise<void>;
  readonly hasPermission: (permissionCode: string) => boolean;
};

const CompanyTeamContext = createContext<CompanyTeamSession | null>(null);

export function CompanyTeamAccess({ children, returnTo = "/my/team" }: { readonly children: React.ReactNode; readonly returnTo?: string }) {
  const { authentication } = useAuthSession();
  const scope = `${authentication?.account.id ?? "anonymous"}:${authentication?.companyContext?.companyId ?? "none"}`;
  return <CompanyTeamAccessInner key={scope} returnTo={returnTo}>{children}</CompanyTeamAccessInner>;
}

function CompanyTeamAccessInner({
  children,
  returnTo = "/my/team",
}: {
  readonly children: React.ReactNode;
  readonly returnTo?: string;
}) {
  const { authentication, status, refreshAuthentication } = useAuthSession();
  const accessToken = authentication?.accessToken ?? null;
  const companyId = authentication?.companyContext?.companyId ?? null;
  const [memberCountRevision, setMemberCountRevision] = useState(0);
  const [permissionCodes, setPermissionCodes] = useState<readonly string[]>([]);
  const [permissionStatus, setPermissionStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [permissionCompanyId, setPermissionCompanyId] = useState<number | null>(null);

  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const loadPermissions = useCallback(async () => {
    if (!accessToken || companyId === null) return;
    try {
      const result = await getCurrentCompanyPermissions(accessToken, companyId);
      if (!mounted.current) return;
      setPermissionCodes(result.permissionCodes);
      setPermissionStatus("ready");
      setPermissionCompanyId(companyId);
    } catch {
      if (!mounted.current) return;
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
    const empty = <CompanyOnboardingNavigation><div className="flex min-h-[calc(100dvh-116px)] items-center justify-center"><div className="w-[369px] max-w-full text-center"><Image src="/icon/figma/search-company.png" width={80} height={80} alt="" className="mx-auto" /><h1 className="mt-4 text-xl font-bold leading-7 text-[#343a40]">우리 회사에 딱 맞는 입찰공고,<br />놓치지 않도록 챙겨드릴게요!</h1><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">회사 등록부터 소속 신청까지<br />바로 시작해 보세요.</p><ButtonLink className="mt-[50px] h-12! text-base! font-semibold! leading-[22px]!" href="/auth/company?entry=my" size="lg">우리 회사 찾기</ButtonLink></div></div></CompanyOnboardingNavigation>;
    return returnTo === "/my"
      ? <MyCompanyRequestRedirect accessToken={authentication.accessToken}>{empty}</MyCompanyRequestRedirect>
      : empty;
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
        memberCountRevision,
        refreshMemberCount: () => setMemberCountRevision(value => value + 1),
        refreshContext: async () => {
          if (!mounted.current) return;
          const updated = await refreshAuthentication();
          if (!mounted.current || updated.account.id !== authentication.account.id) return;
          if (updated.companyContext?.companyId === companyId) {
            const result = await getCurrentCompanyPermissions(updated.accessToken, companyId!);
            if (mounted.current) setPermissionCodes(result.permissionCodes);
          }
        },
        hasPermission: (permissionCode) => permissionCodes.includes(permissionCode),
      }}
    >
      {children}
    </CompanyTeamContext.Provider>
  );
}

function MyCompanyRequestRedirect({ accessToken, children }: { accessToken: string; children: React.ReactNode }) {
  const router = useRouter();
  const { refreshAuthentication } = useAuthSession();
  const [state, setState] = useState<"loading" | "refreshing" | "empty" | "error">("loading");
  useEffect(() => {
    if (state !== "loading") return;
    let active = true;
    void getMyCompanyMembershipRequest(accessToken).then(request => {
      if (!active) return;
      if (request.status === "PENDING" || request.status === "REJECTED") {
        router.replace("/auth/company/find?entry=my");
      } else if (request.status === "APPROVED") {
        setState("refreshing");
      } else {
        setState("empty");
      }
    }).catch(caught => {
      if (active) setState(caught instanceof CompanyMembershipApiError && caught.status === 404 ? "empty" : "error");
    });
    return () => { active = false; };
  }, [accessToken, router, state]);

  // 소속이 생기면 상위 화면이 교체된다. 과거 승인만 남았다면 토큰이 바뀌어도 재조회하지 않는다.
  useEffect(() => {
    if (state !== "refreshing") return;
    let active = true;
    void refreshAuthentication().then(() => {
      if (active) setState("empty");
    }).catch(() => {
      if (active) setState("error");
    });
    return () => { active = false; };
  }, [refreshAuthentication, state]);

  if (state === "loading" || state === "refreshing") return <CenteredState label="진행 중인 소속 신청을 확인하고 있어요." loading />;
  if (state === "error") return <CenteredState label="소속 신청 상태를 불러오지 못했어요.">
    <button type="button" className="text-primary-400" onClick={() => setState("loading")}>다시 확인</button>
  </CenteredState>;
  return children;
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
