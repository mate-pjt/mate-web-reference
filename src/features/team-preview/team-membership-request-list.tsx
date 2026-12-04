"use client";

import Link from "@/components/ui/fixture-link";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import type { CompanyMembershipRequestReviewPageResponse } from "@/data/company-membership/review-api-types";
import {
  CompanyMembershipReviewApiError,
  getCompanyMembershipRequests,
} from "@/data/company-membership/review-client";

import { useCompanyTeamSession } from "./company-team-access";

const PAGE_SIZE = 10;

export function TeamMembershipRequestListConnected() {
  const session = useCompanyTeamSession();
  return (
    <TeamMembershipRequestList
      accessToken={session.accessToken}
      accountId={session.accountId}
      companyId={session.companyId}
      key={`${session.accountId}:${session.companyId}`}
    />
  );
}

export function TeamMembershipRequestList({
  accessToken,
  accountId,
  companyId,
}: {
  readonly accessToken: string;
  readonly accountId: number;
  readonly companyId: number;
}) {
  const scope = `${accountId}:${companyId}`;
  const [pageNumber, setPageNumber] = useState(0);
  const [result, setResult] = useState<CompanyMembershipRequestReviewPageResponse | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const loadKey = `${scope}:${pageNumber}`;

  const load = useCallback(async () => {
    setError(null);
    setLoadedKey("");
    try {
      const loaded = await getCompanyMembershipRequests(accessToken, companyId, pageNumber, PAGE_SIZE);
      setResult(loaded);
      setLoadedKey(loadKey);
    } catch (cause) {
      setError(reviewListErrorMessage(cause));
      setLoadedKey(loadKey);
    }
  }, [accessToken, companyId, loadKey, pageNumber]);

  useEffect(() => {
    let active = true;
    void getCompanyMembershipRequests(accessToken, companyId, pageNumber, PAGE_SIZE)
      .then((loaded) => {
        if (!active) return;
        setResult(loaded);
        setLoadedKey(loadKey);
      })
      .catch((cause) => {
        if (!active) return;
        setError(reviewListErrorMessage(cause));
        setLoadedKey(loadKey);
      });
    return () => {
      active = false;
    };
  }, [accessToken, companyId, loadKey, pageNumber]);

  const currentResult = loadedKey === loadKey ? result : null;
  if (loadedKey !== loadKey) return <StatePanel label="소속 신청을 불러오고 있어요." loading />;
  if (error) {
    return (
      <StatePanel label={error}>
        <Button onClick={() => void load()} size="sm">다시 불러오기</Button>
      </StatePanel>
    );
  }
  if (!currentResult) return <StatePanel label="소속 신청을 불러오지 못했습니다." />;

  return (
    <div>
      <div>
        <h2 className="text-lg font-bold leading-[25px] text-grayscale-900">합류 신청</h2>
        <p className="mt-2 type-body-8 text-grayscale-600">
          신청자가 요청한 대표자 여부와 직급을 확인한 뒤 승인 내용을 확정할 수 있어요.
        </p>
      </div>

      {currentResult.content.length === 0 ? (
        <StatePanel label="대기 중인 소속 신청이 없습니다." />
      ) : (
        <>
          <div className="mt-8 overflow-hidden rounded-xl border border-grayscale-200">
            <table className="w-full table-fixed border-separate border-spacing-0 text-left">
              <colgroup>
                <col className="w-[18%]" />
                <col className="w-[25%]" />
                <col className="w-[16%]" />
                <col className="w-[23%]" />
                <col className="w-[18%]" />
              </colgroup>
              <thead className="bg-grayscale-50 type-body-7 text-grayscale-500">
                <tr>
                  {['이름', 'Google 확인 이메일', '신청 구분', '신청일', '작업'].map((label) => (
                    <th className="border-b border-grayscale-200 px-4 py-4 font-medium" key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="type-body-8 text-grayscale-700">
                {currentResult.content.map((request) => (
                  <tr key={request.requestId}>
                    <td className="border-b border-grayscale-100 px-4 py-5 type-body-6 text-grayscale-800">
                      {request.accountName ?? "이름 미제공"}
                    </td>
                    <td className="break-all border-b border-grayscale-100 px-4 py-5">
                      {request.googleVerifiedEmail ?? "이메일 미제공"}
                    </td>
                    <td className="border-b border-grayscale-100 px-4 py-5">
                      {request.requestedRepresentative
                        ? "대표자"
                        : request.requestedPositionName ?? request.proposedPositionName ?? "일반 구성원"}
                    </td>
                    <td className="border-b border-grayscale-100 px-4 py-5">{formatDateTime(request.createdAt)}</td>
                    <td className="border-b border-grayscale-100 px-4 py-5">
                      <Link
                        className="rounded-lg bg-primary-100 px-3 py-2 type-body-7 text-primary-700 hover:bg-primary-200"
                        href={`/my/team/requests/${request.requestId}`}
                      >
                        {request.capabilities.canReview ? "검토" : "보기"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {currentResult.totalPages > 1 ? (
            <div className="mt-8 flex justify-center">
              <Pagination
                onPageChange={(nextPage) => setPageNumber(nextPage - 1)}
                page={currentResult.page + 1}
                totalPages={currentResult.totalPages}
              />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function reviewListErrorMessage(error: unknown): string {
  if (error instanceof CompanyMembershipReviewApiError && error.status === 403) {
    return "소속 신청 목록을 볼 권한이 없습니다.";
  }
  return "소속 신청을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(date);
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
    <div className="mt-8 rounded-xl bg-grayscale-50 px-6 py-12 text-center">
      {loading ? <span aria-hidden className="mx-auto mb-4 block size-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" /> : null}
      <p className="type-body-8 text-grayscale-600">{label}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  );
}
