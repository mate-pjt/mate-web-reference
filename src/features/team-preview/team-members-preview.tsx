"use client";

import Link from "@/components/ui/fixture-link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import type {
  CompanyTeamMemberPageResponse,
} from "@/data/company-team/api-types";
import { CompanyTeamApiError, getCompanyMembers } from "@/data/company-team/client";
import { TeamMemberTable } from "./team-member-table";

import { useCompanyTeamSession } from "./company-team-access";

const PAGE_SIZE = 20;

export function TeamMembersConnected() {
  const { accessToken, accountId, companyId } = useCompanyTeamSession();
  return <TeamMembers accessToken={accessToken} accountId={accountId} companyId={companyId} key={`${accountId}:${companyId}`} />;
}

function TeamMembers({ accessToken, accountId, companyId }: { readonly accessToken: string; readonly accountId: number; readonly companyId: number }) {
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
          <TeamMemberTable members={result.content} action={(member, className) => {
            const editable = member.capabilities.canChangePermissions || member.capabilities.canChangePosition || member.capabilities.canRequestPermissionChange || member.capabilities.canRequestPositionChange || member.capabilities.canRequestRemoval || member.capabilities.canRemove || member.capabilities.canSelfDemote || member.capabilities.canAppointSelfRepresentative;
            return <Link className={className} href={`/my/team/members/${member.membershipId}`}>
              {editable && member.accountId !== accountId ? "편집" : "보기"}
            </Link>;
          }} />

          {result.totalPages > 1 ? (
            <div className="mt-8 flex justify-center">
              <Pagination page={page + 1} totalPages={result.totalPages} onPageChange={(next) => setPage(next - 1)} />
            </div>
          ) : null}
        </>
      )}

    </section>
  );
}

function memberErrorMessage(error: unknown): string {
  if (!(error instanceof CompanyTeamApiError)) return "팀원 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
  if (error.status === 403) return "회사 팀원 목록을 볼 권한이 없습니다.";
  return error.message;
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
