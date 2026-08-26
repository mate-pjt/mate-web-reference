"use client";

import { ButtonLink } from "@/components/ui/button";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

export function CompanyMergeAccess({
  children,
  returnTo,
}: {
  readonly children: (session: {
    readonly accessToken: string;
    readonly accountId: number;
    readonly currentCompanyId: number | null;
  }) => React.ReactNode;
  readonly returnTo: string;
}) {
  const { authentication, status } = useAuthSession();

  if (status === "loading") return <CenteredState label="로그인 상태를 확인하고 있어요." loading />;
  if (status !== "authenticated" || !authentication) {
    return (
      <CenteredState label="회사 합치기 상태를 보려면 Google 로그인이 필요해요.">
        <ButtonLink href={`/auth?returnTo=${encodeURIComponent(returnTo)}`} size="lg">Google 로그인</ButtonLink>
      </CenteredState>
    );
  }
  return children({
    accessToken: authentication.accessToken,
    accountId: authentication.account.id,
    currentCompanyId: authentication.companyContext?.companyId ?? null,
  });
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
