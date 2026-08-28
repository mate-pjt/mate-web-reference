"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { Button, ButtonLink } from "@/components/ui/button";
import { CompanyMergeApiError, getCurrentCompanyMergeCase } from "@/data/company-merge/client";

import { CompanyMergeAccess } from "./company-merge-access";

export function CurrentCompanyMergeCaseAccess() {
  return (
    <CompanyMergeAccess returnTo="/my/company-merge">
      {({ accessToken, accountId, currentCompanyId }) => currentCompanyId ? (
        <CurrentCompanyMergeCase
          accessToken={accessToken}
          accountId={accountId}
          companyId={currentCompanyId}
          key={`${accountId}:${currentCompanyId}`}
        />
      ) : (
        <StatePanel label="먼저 회사를 등록하거나 기존 회사에 소속을 신청해 주세요.">
          <ButtonLink href="/auth/company" size="lg">회사 연결하기</ButtonLink>
        </StatePanel>
      )}
    </CompanyMergeAccess>
  );
}

function CurrentCompanyMergeCase({
  accessToken,
  accountId,
  companyId,
}: {
  readonly accessToken: string;
  readonly accountId: number;
  readonly companyId: number;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [loadedAttempt, setLoadedAttempt] = useState(-1);
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getCurrentCompanyMergeCase(accessToken, companyId)
      .then((mergeCase) => {
        if (!active) return;
        setError(null);
        if (!mergeCase) {
          setEmpty(true);
          setLoadedAttempt(attempt);
          return;
        }
        router.replace(`/my/company-merge/${mergeCase.caseId}?companyId=${companyId}`);
      })
      .catch((cause) => {
        if (!active) return;
        setEmpty(false);
        setError(currentCaseErrorMessage(cause));
        setLoadedAttempt(attempt);
      });
    return () => {
      active = false;
    };
  }, [accessToken, accountId, attempt, companyId, router]);

  if (loadedAttempt !== attempt) return <StatePanel label="현재 회사 합치기 상태를 확인하고 있어요." loading />;
  if (error) {
    return (
      <StatePanel label={error}>
        <Button onClick={() => setAttempt((current) => current + 1)} size="sm">다시 확인</Button>
      </StatePanel>
    );
  }
  if (empty) return <StatePanel label="현재 진행 중인 회사 합치기 또는 구성원 재검토가 없습니다." />;
  return <StatePanel label="회사 합치기 화면으로 이동하고 있어요." loading />;
}

function currentCaseErrorMessage(error: unknown): string {
  if (error instanceof CompanyMergeApiError && error.status === 403) return "회사 합치기 상태를 볼 권한이 없습니다.";
  return "현재 회사 합치기 상태를 불러오지 못했습니다.";
}

function StatePanel({
  children,
  label,
  loading = false,
}: {
  readonly children?: React.ReactNode;
  readonly label: string;
  readonly loading?: boolean;
}) {
  return (
    <div className="rounded-xl bg-grayscale-50 px-6 py-12 text-center">
      {loading ? <span aria-hidden className="mx-auto mb-4 block size-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" /> : null}
      <p className="type-body-8 text-grayscale-600">{label}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  );
}
