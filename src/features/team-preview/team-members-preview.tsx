"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import type {
  CompanyPermissionPreset,
  CompanyTeamMemberPageResponse,
} from "@/data/company-team/api-types";
import { CompanyTeamApiError, getCompanyMembers } from "@/data/company-team/client";

import { useCompanyTeamSession } from "./company-team-access";

const PAGE_SIZE = 20;

const roleLabels: Readonly<Record<CompanyPermissionPreset, string>> = {
  ADMIN: "관리자",
  AGENT: "대리인",
  VIEWER: "뷰어",
};

const roleTones: Readonly<Record<CompanyPermissionPreset, string>> = {
  ADMIN: "bg-primary-100 text-primary-700",
  AGENT: "bg-success-surface text-success",
  VIEWER: "bg-grayscale-100 text-grayscale-600",
};

export function TeamMembersConnected() {
  const { accessToken, companyId } = useCompanyTeamSession();
  return <TeamMembers accessToken={accessToken} companyId={companyId} key={companyId} />;
}

function TeamMembers({ accessToken, companyId }: { readonly accessToken: string; readonly companyId: number }) {
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<CompanyTeamMemberPageResponse | null>(null);
  const [loadedPage, setLoadedPage] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void getCompanyMembers(accessToken, companyId, page, PAGE_SIZE)
      .then((next) => {
        if (!active) return;
        setResult(next);
        setError(null);
        setLoadedPage(page);
      })
      .catch((cause) => {
        if (!active) return;
        setError(memberErrorMessage(cause));
        setLoadedPage(page);
      });
    return () => {
      active = false;
    };
  }, [accessToken, companyId, loadAttempt, page]);

  return (
    <section>
      <div>
        <h1 className="type-heading-5 text-grayscale-900">우리 팀원을 한곳에서 관리해요!</h1>
        <p className="mt-2 type-body-8 text-grayscale-600">팀원의 연락처, 직급과 역할을 확인하고 허용된 정보를 편집할 수 있어요.</p>
      </div>

      {loadedPage !== page ? (
        <StatePanel label="활성 팀원을 불러오고 있어요." loading />
      ) : error ? (
        <StatePanel label={error}>
          <Button onClick={() => { setLoadedPage(-1); setLoadAttempt((current) => current + 1); }} size="sm">다시 불러오기</Button>
        </StatePanel>
      ) : !result || result.content.length === 0 ? (
        <StatePanel label="현재 회사에 등록된 활성 팀원이 없습니다." />
      ) : (
        <>
          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[920px] table-fixed border-separate border-spacing-0 text-left">
              <colgroup>
                <col className="w-[11%]" />
                <col className="w-[24%]" />
                <col className="w-[12%]" />
                <col className="w-[10%]" />
                <col className="w-[14%]" />
                <col className="w-[18%]" />
                <col className="w-[11%]" />
              </colgroup>
              <thead className="type-body-7 text-grayscale-500">
                <tr>
                  {["이름", "연락용 이메일", "직급", "역할", "가입일", "마지막 Google 로그인", "작업"].map((label) => (
                    <th className="border-b border-grayscale-200 px-4 py-4 font-medium" key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="type-body-8 text-grayscale-700">
                {result.content.map((member) => {
                  const editable = member.capabilities.canChangePermissions || member.capabilities.canChangePosition || member.capabilities.canRequestPermissionChange || member.capabilities.canRequestPositionChange || member.capabilities.canRequestRemoval || member.capabilities.canRemove || member.capabilities.canSelfDemote || member.capabilities.canAppointSelfRepresentative;
                  return (
                    <tr key={member.membershipId}>
                      <td className="border-b border-grayscale-100 px-4 py-5 type-body-6 text-grayscale-800">{member.displayName ?? "이름 미제공"}</td>
                      <td className="break-all border-b border-grayscale-100 px-4 py-5">{member.contactEmail}</td>
                      <td className="border-b border-grayscale-100 px-4 py-5">{member.positionName}</td>
                      <td className="border-b border-grayscale-100 px-4 py-5">
                        <span className={`rounded-md px-2 py-1 type-caption-2 ${roleTones[member.role]}`}>{roleLabels[member.role]}</span>
                      </td>
                      <td className="border-b border-grayscale-100 px-4 py-5">{formatDate(member.joinedAt)}</td>
                      <td className="border-b border-grayscale-100 px-4 py-5">{member.lastLoginAt ? formatDateTime(member.lastLoginAt) : "—"}</td>
                      <td className="border-b border-grayscale-100 px-4 py-5">
                        <Link className="rounded-lg bg-primary-100 px-3 py-2 type-body-7 text-primary-700 hover:bg-primary-200" href={`/my/team/members/${member.membershipId}`}>
                          {editable ? "편집" : "보기"}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {result.totalPages > 1 ? (
            <div className="mt-8 flex justify-center">
              <Pagination page={page + 1} totalPages={result.totalPages} onPageChange={(next) => setPage(next - 1)} />
            </div>
          ) : null}
        </>
      )}

      {result?.capabilities.canManagePositions ? (
        <div className="mt-8 flex justify-end">
          <Link className="type-body-7 text-primary-700 hover:text-primary-900" href="/my/team/positions">회사 직급 관리하기 →</Link>
        </div>
      ) : null}
    </section>
  );
}

function memberErrorMessage(error: unknown): string {
  if (!(error instanceof CompanyTeamApiError)) return "팀원 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
  if (error.status === 403) return "회사 팀원 목록을 볼 권한이 없습니다.";
  return error.message;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" }).format(date);
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("ko-KR", { dateStyle: "short", timeStyle: "short" }).format(date);
}

function StatePanel({ children, label, loading = false }: { readonly children?: React.ReactNode; readonly label: string; readonly loading?: boolean }) {
  return (
    <div className="mt-8 rounded-xl bg-grayscale-50 px-6 py-12 text-center">
      {loading ? <span aria-hidden className="mx-auto mb-4 block size-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" /> : null}
      <p className="type-body-8 text-grayscale-600">{label}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  );
}
