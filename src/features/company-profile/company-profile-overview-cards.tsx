"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type {
  CompanyProfileEnrichmentRunResponse,
  CompanyProfileProposalPageResponse,
  CompanyProfileProposalResponse,
  CompanyPublicCertificationsResponse,
  PreferredBidNoticeAmountRange,
} from "@/data/company-profile/api-types";
import {
  createCompanyProfileEnrichmentRun,
  getCompanyBidNoticePreference,
  getCompanyConstructionCapabilities,
  getCompanyProfileChangeProposals,
  getCompanyProfileEnrichmentRun,
  getCompanyPublicCertifications,
} from "@/data/company-profile/client";
import { useCompanyTeamSession } from "@/features/team-preview/company-team-access";

import { CompanyProfileCertificateProposalModal } from "./company-profile-certificate-proposal-modal";

const FULL_PERMISSION_SET = [
  "COMPANY_INFORMATION_VIEW",
  "COMPANY_INFORMATION_EDIT",
  "COMPANY_INFORMATION_REFRESH_REQUEST",
  "COMPANY_INFORMATION_CHANGE_REVIEW",
  "COMPANY_VERIFICATION_DOCUMENT_MANAGE",
  "COMPANY_MEMBER_LIST_VIEW",
  "COMPANY_MEMBER_INVITE",
  "COMPANY_MEMBERSHIP_REQUEST_REVIEW",
  "COMPANY_MEMBER_PROFILE_EDIT",
  "COMPANY_MEMBER_PERMISSION_MANAGE",
  "COMPANY_MEMBER_REMOVE",
  "COMPANY_POSITION_MANAGE",
  "COMPANY_MERGE_REQUEST",
  "COMPANY_MERGE_REVIEW",
  "COMPANY_APPEAL_SUBMIT",
] as const;

export function CompanyProfileOverviewCards() {
  const { permissionCodes, hasPermission } = useCompanyTeamSession();
  const hasFullPermissionSet = FULL_PERMISSION_SET.every((permission) => permissionCodes.includes(permission));

  return (
    <section>
      <div className="mb-5">
        <h2 className="type-heading-6 text-grayscale-900">회사 운영 정보</h2>
        <p className="mt-2 type-body-8 text-grayscale-500">필요한 정보는 각각 따로 불러오므로 한 항목의 오류가 다른 항목을 막지 않아요.</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {hasPermission("COMPANY_INFORMATION_VIEW") ? <CapabilityCard /> : null}
        {hasPermission("COMPANY_INFORMATION_VIEW") ? <CertificationCard /> : null}
        {hasFullPermissionSet ? <BidPreferenceCard /> : null}
        {hasPermission("COMPANY_INFORMATION_REFRESH_REQUEST") ? <ProfileRefreshCard /> : null}
        {hasPermission("COMPANY_INFORMATION_CHANGE_REVIEW") ? <ProfileProposalCard /> : null}
      </div>
    </section>
  );
}

function CapabilityCard() {
  const { accessToken, companyId } = useCompanyTeamSession();
  const query = useCardQuery(
    useCallback(() => getCompanyConstructionCapabilities(accessToken, companyId), [accessToken, companyId]),
  );

  return (
    <InformationCard title="시공능력">
      <CardQueryState query={query}>
        {(data) => {
          const assessments = data.industries.flatMap((industry) =>
            industry.assessments.map((assessment) => ({ ...assessment, industryName: industry.industryName })),
          );
          if (assessments.length === 0) return <Empty label="확인된 시공능력 정보가 없어요." />;
          return (
            <div className="space-y-3">
              {assessments.slice(0, 3).map((assessment) => (
                <div className="flex items-start justify-between gap-4" key={assessment.assessmentId}>
                  <div>
                    <p className="type-body-7 text-grayscale-800">{assessment.assessmentSubjectName}</p>
                    <p className="mt-1 type-caption-1 text-grayscale-400">{assessment.industryName}</p>
                  </div>
                  <p className="shrink-0 type-body-7 text-grayscale-700">{formatKrw(assessment.amountKrw)}</p>
                </div>
              ))}
              {assessments.length > 3 ? <p className="type-caption-1 text-grayscale-400">외 {assessments.length - 3}건</p> : null}
            </div>
          );
        }}
      </CardQueryState>
    </InformationCard>
  );
}

function CertificationCard() {
  const { accessToken, companyId } = useCompanyTeamSession();
  const query = useCardQuery(
    useCallback(() => getCompanyPublicCertifications(accessToken, companyId), [accessToken, companyId]),
  );

  return (
    <InformationCard title="공공 인증">
      <CardQueryState query={query}>
        {(data) => (
          <div className="space-y-3">
            {data.items.map((item) => (
              <div className="flex items-center justify-between" key={item.type}>
                <span className="type-body-7 text-grayscale-700">{certificationLabel(item.type)}</span>
                <StatusBadge status={item.status} />
              </div>
            ))}
          </div>
        )}
      </CardQueryState>
    </InformationCard>
  );
}

function BidPreferenceCard() {
  const { accessToken, companyId } = useCompanyTeamSession();
  const query = useCardQuery(
    useCallback(() => getCompanyBidNoticePreference(accessToken, companyId), [accessToken, companyId]),
  );

  return (
    <InformationCard title="희망 입찰공고 금액대">
      <CardQueryState query={query}>
        {(data) => <p className="type-body-6 text-grayscale-800">{preferenceLabel(data.preferredBidNoticeAmountRange)}</p>}
      </CardQueryState>
    </InformationCard>
  );
}

function ProfileRefreshCard() {
  const { accessToken, companyId } = useCompanyTeamSession();
  const [run, setRun] = useState<CompanyProfileEnrichmentRunResponse | null>(null);
  const [status, setStatus] = useState<"idle" | "starting" | "polling" | "error">("idle");

  useEffect(() => {
    if (!run || (run.status !== "PENDING" && run.status !== "RUNNING")) return;
    const timer = window.setTimeout(async () => {
      setStatus("polling");
      try {
        // 시작 응답의 run ID로 같은 작업만 확인해 다른 관리자의 요청과 섞이지 않게 한다.
        const next = await getCompanyProfileEnrichmentRun(accessToken, companyId, run.id);
        setRun(next);
        setStatus("idle");
      } catch {
        setStatus("error");
      }
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [accessToken, companyId, run]);

  async function start() {
    setStatus("starting");
    try {
      // 한 번의 버튼 클릭이 중복 요청되어도 같은 실행으로 처리되도록 고유 키를 함께 보낸다.
      const next = await createCompanyProfileEnrichmentRun(accessToken, companyId, crypto.randomUUID());
      setRun(next);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  const running = run?.status === "PENDING" || run?.status === "RUNNING";
  return (
    <InformationCard title="회사 정보 최신화">
      <p className="type-body-8 text-grayscale-500">나라장터 공개 정보에서 시공능력과 공공 인증을 다시 확인합니다.</p>
      {run ? (
        <div className="mt-4">
          <p className="type-body-7 text-grayscale-700">{refreshStatusLabel(run.status)}</p>
          <p className="mt-1 type-caption-1 text-grayscale-400">{run.completedSteps} / {run.totalSteps} 항목 확인</p>
        </div>
      ) : null}
      {status === "error" ? <p className="mt-3 type-body-8 text-red-500">최신화 상태를 확인하지 못했어요. 다시 요청할 수 있어요.</p> : null}
      <button
        className="mt-5 rounded-lg bg-primary-400 px-5 py-3 type-body-7 text-white disabled:opacity-50"
        disabled={status === "starting" || status === "polling" || running}
        onClick={() => void start()}
        type="button"
      >
        {status === "starting" || running ? "최신화 중" : "최신화 요청"}
      </button>
    </InformationCard>
  );
}

function ProfileProposalCard() {
  const { accessToken, companyId } = useCompanyTeamSession();
  const [reviewingProposal, setReviewingProposal] = useState<CompanyProfileProposalResponse | null>(null);
  const query = useCardQuery(
    useCallback(() => getCompanyProfileChangeProposals(accessToken, companyId), [accessToken, companyId]),
  );

  function applyLatestProposal(latest: CompanyProfileProposalResponse) {
    setReviewingProposal(latest);
    query.update((current) => updateProposalPage(current, latest));
  }

  return (
    <>
      <InformationCard title="회사 정보 변경 제안">
        <CardQueryState query={query}>
          {(data) => data.totalElements === 0 ? (
            <Empty label="검토할 변경 제안이 없어요." />
          ) : (
            <div>
              <p className="type-body-6 text-grayscale-800">검토 대기 {data.totalElements}건</p>
              <div className="mt-4 space-y-3">
                {data.items.map((proposal) => {
                  const pendingCount = proposal.items.filter((item) => item.status === "PENDING").length;
                  const certificate = proposal.source.type === "BUSINESS_REGISTRATION_CERTIFICATE";
                  return (
                    <div className="rounded-xl bg-grayscale-50 p-4" key={proposal.proposalId}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="type-body-7 text-grayscale-700">
                            {certificate ? "사업자등록증명" : proposalSourceLabel(proposal)}
                          </p>
                          <p className="mt-1 type-caption-1 text-grayscale-500">
                            {pendingCount}개 항목 · {formatDate(proposal.detectedAt)} 발견
                          </p>
                          {certificate ? (
                            <p className="mt-1 type-caption-1 text-grayscale-400">{certificateSummary(proposal)}</p>
                          ) : null}
                        </div>
                        {certificate ? (
                          <Button disabled={pendingCount === 0} onClick={() => setReviewingProposal(proposal)} size="xs" variant="secondary">
                            변경 내용 검토
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardQueryState>
      </InformationCard>
      {reviewingProposal ? (
        <CompanyProfileCertificateProposalModal
          accessToken={accessToken}
          companyId={companyId}
          key={reviewingProposal.proposalId}
          onClose={() => setReviewingProposal(null)}
          onProposalChange={applyLatestProposal}
          proposal={reviewingProposal}
        />
      ) : null}
    </>
  );
}

type CardQuery<T> = {
  readonly data: T | null;
  readonly status: "loading" | "ready" | "error";
  readonly retry: () => void;
  readonly update: (updater: (current: T) => T) => void;
};

function useCardQuery<T>(load: () => Promise<T>): CardQuery<T> {
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<CardQuery<T>["status"]>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void load()
      .then((next) => {
        if (!active) return;
        setData(next);
        setStatus("ready");
      })
      .catch(() => {
        if (!active) return;
        setStatus("error");
      });
    return () => { active = false; };
  }, [attempt, load]);

  return {
    data,
    status,
    retry: () => {
      setStatus("loading");
      setAttempt((current) => current + 1);
    },
    update: (updater) => setData((current) => current ? updater(current) : current),
  };
}

function CardQueryState<T>({
  children,
  query,
}: {
  readonly children: (data: T) => React.ReactNode;
  readonly query: CardQuery<T>;
}) {
  if (query.status === "loading") return <CardLoading />;
  if (query.status === "error" || !query.data) {
    return (
      <div>
        <p className="type-body-8 text-grayscale-500">정보를 불러오지 못했어요.</p>
        <button className="mt-3 type-body-7 text-primary-500" onClick={query.retry} type="button">다시 시도</button>
      </div>
    );
  }
  return children(query.data);
}

function InformationCard({ children, title }: { readonly children: React.ReactNode; readonly title: string }) {
  return (
    <article className="min-h-52 rounded-2xl border border-grayscale-100 bg-white p-6">
      <h3 className="mb-5 type-body-5 text-grayscale-800">{title}</h3>
      {children}
    </article>
  );
}

function CardLoading() {
  return <div className="flex items-center gap-3 type-body-8 text-grayscale-400"><span aria-hidden className="block size-5 animate-spin rounded-full border-2 border-primary-100 border-t-primary-400" />불러오는 중</div>;
}

function Empty({ label }: { readonly label: string }) {
  return <p className="type-body-8 text-grayscale-500">{label}</p>;
}

function StatusBadge({ status }: { readonly status: "YES" | "NO" | "UNKNOWN" }) {
  const label = status === "YES" ? "인증" : status === "NO" ? "해당 없음" : "확인 필요";
  const tone = status === "YES" ? "bg-green-50 text-green-700" : "bg-grayscale-100 text-grayscale-500";
  return <span className={`rounded-full px-3 py-1 type-caption-1 ${tone}`}>{label}</span>;
}

function certificationLabel(type: CompanyPublicCertificationsResponse["items"][number]["type"]): string {
  return type === "WOMEN_OWNED" ? "여성기업" : type === "DISABLED_OWNED" ? "장애인기업" : "사회적기업";
}

function preferenceLabel(range: PreferredBidNoticeAmountRange | null): string {
  const labels: Record<PreferredBidNoticeAmountRange, string> = {
    BELOW_100_MILLION: "1억 원 미만",
    FROM_100_MILLION_TO_500_MILLION: "1억 원 ~ 5억 원",
    FROM_500_MILLION_TO_1_BILLION: "5억 원 ~ 10억 원",
    FROM_1_BILLION_TO_5_BILLION: "10억 원 ~ 50억 원",
    AT_LEAST_5_BILLION: "50억 원 이상",
    ANY: "금액 무관",
  };
  return range ? labels[range] : "아직 선택하지 않았어요.";
}

function refreshStatusLabel(status: CompanyProfileEnrichmentRunResponse["status"]): string {
  if (status === "PENDING") return "최신화 대기 중";
  if (status === "RUNNING") return "최신 정보 확인 중";
  if (status === "COMPLETED") return "최신화 완료";
  return "최신화 취소됨";
}

function formatKrw(value: number | string): string {
  return `${Number(value).toLocaleString("ko-KR")}원`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" }).format(date);
}

function proposalSourceLabel(proposal: CompanyProfileProposalResponse): string {
  if (proposal.source.type === "G2B_REPORT") return "나라장터 공개 정보";
  if (proposal.source.type === "NARA_REGISTERED_INDUSTRIES") return "나라장터 등록 업종";
  return "사업자등록증명";
}

function certificateSummary(proposal: CompanyProfileProposalResponse): string {
  const version = proposal.source.versionNumber ? `${proposal.source.versionNumber}차 문서` : "문서 version 미제공";
  const issueDate = proposal.source.issueDate ? ` · ${proposal.source.issueDate} 발급` : "";
  return `${version}${issueDate}`;
}

function updateProposalPage(
  page: CompanyProfileProposalPageResponse,
  latest: CompanyProfileProposalResponse,
): CompanyProfileProposalPageResponse {
  const terminal = latest.status === "DECIDED" || latest.status === "SUPERSEDED";
  return {
    ...page,
    items: terminal
      ? page.items.filter((proposal) => proposal.proposalId !== latest.proposalId)
      : page.items.map((proposal) => proposal.proposalId === latest.proposalId ? latest : proposal),
    totalElements: terminal ? Math.max(0, page.totalElements - 1) : page.totalElements,
  };
}
