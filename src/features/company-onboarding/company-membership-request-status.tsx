import { InfoIcon } from "@/components/icons";
import Link from "@/components/ui/fixture-link";
import { Button } from "@/components/ui/button";
import type { CompanyMembershipApplicationContextResponse, CompanyMembershipRequestResponse } from "@/data/company-membership/api-types";
import { CompanySummary } from "./company-search-results";

export function CompanyMembershipRequestStatus({ account, cancelling, error, onCancel, onStartAgain, request }: {
  readonly account?: Pick<CompanyMembershipApplicationContextResponse, "accountName" | "googleVerifiedEmail"> | null;
  readonly cancelling: boolean;
  readonly error: string | null;
  readonly onCancel: () => void;
  readonly onStartAgain: () => void;
  readonly request: CompanyMembershipRequestResponse;
}) {
  const pending = request.status === "PENDING";
  const rejected = request.status === "REJECTED";
  return <div data-membership-screen="status" data-membership-status={pending ? "pending" : rejected ? "rejected" : "resolved"}>
    <h2 data-onboarding-step-title className="text-xl font-bold leading-7 text-grayscale-900">{pending ? <><span className="[[data-company-entry=my]_&]:hidden">관리자에게<br />통합 요청을보냈어요!</span><span className="hidden [[data-company-entry=my]_&]:inline">관리자가 통합 요청을<br />확인하고 있어요!</span></> : rejected ? <>관리자가 통합 요청을<br />거절했어요!</> : request.status === "APPROVED" ? "통합 요청이 승인됐어요!" : "통합 요청을 취소했어요."}</h2>
    <div className="mt-6 rounded-2xl border border-grayscale-200 p-[19px]">
      <div className="flex items-center justify-between gap-4"><CompanySummary company={request.company} /><span className={`shrink-0 rounded-md px-2 py-1 text-sm font-semibold leading-5 ${pending ? "bg-[#fff9ef] text-[#e89300]" : rejected ? "bg-[#fef3f3] text-[#ee2f3f]" : "bg-grayscale-100 text-grayscale-600"}`}>{requestStatusLabel(request.status)}</span></div>
      <dl className="mt-6 grid grid-cols-2 gap-4 rounded-2xl bg-grayscale-50 p-4">
        <RequestInformation label="이름" value={account?.accountName?.trim() || "미제공"} />
        <RequestInformation label="Google확인 이메일" value={account?.googleVerifiedEmail?.trim() || "미제공"} />
        <RequestInformation label="신청구분" value={request.requestedRepresentative ? "대표자" : "팀원"} />
        <RequestInformation label="신청직급" value={request.requestedRepresentative ? "대표자(자동)" : request.requestedPositionName ?? request.proposedPositionName ?? "미제공"} />
        <RequestInformation label="신청일" value={formatDate(request.createdAt)} />
        <RequestInformation label="전달 메시지" value={request.message || "없음"} />
      </dl>
    </div>
    {request.rejectionReason && <div className="mt-6 rounded-2xl bg-[#fff3f4] p-6"><p className="flex items-center gap-1 text-sm font-semibold leading-5 text-[#e65555]"><InfoIcon className="size-5" />거절 사유</p><p className="mt-4 whitespace-pre-wrap text-sm font-medium leading-5 text-grayscale-800">{request.rejectionReason}</p></div>}
    {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
    <div className={`mt-[30px] grid gap-2 ${pending ? "grid-cols-2 [[data-company-entry=my]_&]:grid-cols-1" : ""}`}>
      <Button className="h-16 w-full rounded-2xl bg-grayscale-50 text-lg font-bold text-grayscale-600" disabled={pending && cancelling} onClick={pending ? onCancel : onStartAgain} size="lg" variant="gray">{pending ? cancelling ? "통합 요청 취소 중..." : "통합 요청 취소하기" : "다른 회사 찾기"}</Button>
      {pending && <Link href="/bids" className="flex h-16 items-center justify-center rounded-2xl bg-primary-400 text-lg font-bold leading-[25px] text-white [[data-company-entry=my]_&]:hidden">입찰공고 보러가기</Link>}
    </div>
    {rejected && <p className="mt-4 flex items-center justify-center gap-2 text-lg font-medium leading-[25px] text-grayscale-600">궁금한점이 있으신가요?<Link href="/qna" className="font-semibold text-grayscale-800 underline">메이트에 문의하기</Link></p>}
  </div>;
}
function RequestInformation({ label, value }: { readonly label: string; readonly value: string }) {
  return <div><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 break-words text-base font-semibold leading-[22px] text-grayscale-900">{value}</dd></div>;
}
function requestStatusLabel(status: CompanyMembershipRequestResponse["status"]): string {
  return { PENDING: "검토 중", APPROVED: "승인 완료", REJECTED: "거절", CANCELED: "신청 취소" }[status];
}
function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(date).replace(/\. /g, ".").replace(/\.$/, "");
}
