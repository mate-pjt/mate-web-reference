import { Button } from "@/components/ui/button";
import type { CompanyMembershipRequestResponse } from "@/data/company-membership/api-types";

import { CompanySummary } from "./company-search-results";

export function CompanyMembershipRequestStatus({
  cancelling,
  error,
  onCancel,
  onStartAgain,
  request,
}: {
  readonly cancelling: boolean;
  readonly error: string | null;
  readonly onCancel: () => void;
  readonly onStartAgain: () => void;
  readonly request: CompanyMembershipRequestResponse;
}) {
  const pending = request.status === "PENDING";

  return (
    <div>
      <div className="rounded-2xl border border-grayscale-200 p-6">
        <div className="flex items-center justify-between gap-4">
          <CompanySummary company={request.company} />
          <span className={`rounded-full px-3 py-1.5 type-caption-1 ${
            pending
              ? "bg-primary-100 text-primary-700"
              : request.status === "REJECTED"
                ? "bg-danger-surface text-danger"
                : "bg-grayscale-100 text-grayscale-600"
          }`}>
            {requestStatusLabel(request.status)}
          </span>
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4 rounded-xl bg-grayscale-50 p-5">
          <RequestInformation
            label="신청 구분"
            value={request.requestedRepresentative ? "대표자" : "일반 구성원"}
          />
          <RequestInformation
            label="신청 직급"
            value={request.requestedRepresentative
              ? "대표자 (자동)"
              : request.requestedPositionName ?? request.proposedPositionName ?? "미제공"}
          />
          <RequestInformation
            label="신청일"
            value={formatDateTime(request.createdAt)}
          />
          <RequestInformation label="전달 메시지" value={request.message || "없음"} />
        </dl>
        {request.rejectionReason ? (
          <div className="mt-4 rounded-xl bg-danger-surface px-4 py-3 type-body-8 text-danger">
            거절 사유: {request.rejectionReason}
          </div>
        ) : null}
      </div>
      {error ? <p className="mt-4 type-body-8 text-danger" role="alert">{error}</p> : null}
      {pending ? (
        <Button
          className="mt-6 w-full"
          disabled={cancelling}
          onClick={onCancel}
          size="lg"
          variant="secondary"
        >
          {cancelling ? "신청 취소 중..." : "소속 신청 취소"}
        </Button>
      ) : (
        <Button className="mt-6 w-full" onClick={onStartAgain} size="lg">
          다른 회사 찾아보기
        </Button>
      )}
    </div>
  );
}

function RequestInformation({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div>
      <dt className="type-body-8 text-grayscale-500">{label}</dt>
      <dd className="mt-1 type-body-7 text-grayscale-800">{value}</dd>
    </div>
  );
}

function requestStatusLabel(status: CompanyMembershipRequestResponse["status"]): string {
  return {
    PENDING: "승인 대기",
    APPROVED: "승인 완료",
    REJECTED: "승인 거절",
    CANCELED: "신청 취소",
  }[status];
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
