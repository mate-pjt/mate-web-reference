"use client";

import { useEffect, useState } from "react";
import { useRouter } from "@/lib/fixture-aware-router";

import { Button, ButtonLink } from "@/components/ui/button";
import Image from "@/components/ui/figma-image";
import type { CompanyMergeCaseResponse } from "@/data/company-merge/api-types";
import { CompanyMergeApiError, getCurrentCompanyMergeCase } from "@/data/company-merge/client";

import { CompanyMergeAccess } from "./company-merge-access";

// 이의제기 기간에는 현재 건 조회에 거절된 요청도 남는다. 신청 회사는 상세에서 이의제기를 계속할 수 있다.
export function isRejectedByReviewer(mergeCase: CompanyMergeCaseResponse, companyId: number) {
  return mergeCase.verifiedCompanyId === companyId
    && mergeCase.status === "REJECTED"
    && mergeCase.rejectionOrigin === "TARGET_REVIEW_REJECTED";
}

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
        if (!mergeCase || isRejectedByReviewer(mergeCase, companyId)) {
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
  if (empty) return <div className="min-h-[calc(100dvh-116px)] pt-[380px] text-center">
    <div className="mx-auto w-[369px] max-w-full"><Image src="/icon/figma/no-result.png" width={80} height={80} alt="" className="mx-auto" />
      <h1 className="mt-4 text-xl font-bold leading-7 text-[#343a40]">아직 들어온 통합 요청이 없어요!</h1>
      <p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">다른 회사에서 통합을 요청하면<br />이곳에서 바로 확인하고 검토할 수 있어요.</p>
    </div>
  </div>;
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
