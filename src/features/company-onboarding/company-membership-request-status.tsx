import { CloseIcon, InfoIcon } from "@/components/icons";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { Button } from "@/components/ui/button";
import type { CompanyMembershipApplicationContextResponse, CompanyMembershipRequestResponse } from "@/data/company-membership/api-types";
import { CompanySummary, InformationRow } from "./company-search-results";

export function CompanyMembershipRequestStatus({ account, cancelling, error, my, onCancel, onStartAgain, request, preview = false }: {
  readonly account: Pick<CompanyMembershipApplicationContextResponse, "accountName" | "googleVerifiedEmail"> | null;
  readonly cancelling: boolean;
  readonly error: string | null;
  readonly my: boolean;
  readonly onCancel: () => void;
  readonly onStartAgain: () => void;
  readonly request: CompanyMembershipRequestResponse;
  readonly preview?: boolean;
}) {
  const pending = request.status === "PENDING";
  const rejected = request.status === "REJECTED";
  const signupSuccess = !my && pending;
  const name = account?.accountName?.trim() || "미제공";
  const email = account?.googleVerifiedEmail?.trim();
  const company = request.company.companyName;
  return <div data-membership-screen="status" data-membership-status={pending ? "pending" : rejected ? "rejected" : "resolved"}>
    {signupSuccess ? <div className="mb-6 text-center">
      <Link inert={cancelling} href={preview ? "/preview/home" : "/"} className="ml-auto block w-fit text-grayscale-700" aria-label="소속 신청 완료 화면 닫기"><CloseIcon className="size-6" /></Link>
      <Image unoptimized src="/icon/24dp/check_circle.svg" width={80} height={80} className="mx-auto mt-[10px]" alt="" />
      <h2 data-onboarding-step-title className="mt-4 font-bold wrap-anywhere">{company}에 소속 신청을 보냈어요!</h2>
      <p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">관리자님이 승인하면 이메일로 바로 알려드릴게요.</p>
    </div> : <div className="mb-4 space-y-6">
      <h2 data-onboarding-step-title className="font-bold wrap-anywhere">
        {pending ? <>{company}에<br />소속 신청을 보냈어요!</> : rejected ? <>{company}에서<br />소속 신청을 거절했어요!</> : "소속 신청이 승인됐어요!"}
      </h2>
      {rejected && request.rejectionReason && <div className="rounded-2xl bg-[#fef3f3] p-6">
        <p className="flex items-center gap-1 text-sm font-semibold leading-5 text-[#e65555]"><InfoIcon className="size-5" />거절 사유</p>
        <p className="mt-4 text-sm font-medium leading-5 whitespace-pre-wrap text-grayscale-700 wrap-anywhere">{request.rejectionReason}</p>
      </div>}
      <CompanySummary company={request.company}>
        <span className={`shrink-0 rounded-md px-2 py-1 text-sm font-semibold leading-5 ${pending ? "bg-[#fff9ef] text-[#e89300]" : rejected ? "bg-[#fef3f3] text-[#ee2f3f]" : "bg-grayscale-100 text-grayscale-600"}`}>
          {pending ? "검토 중" : rejected ? "거절" : "승인 완료"}
        </span>
      </CompanySummary>
    </div>}
    <dl className="space-y-4 rounded-2xl bg-grayscale-50 p-4">
      <InformationRow label="신청자" value={email ? `${name}(${email})` : name} />
      <InformationRow label="신청직급" value={request.requestedRepresentative ? "대표자" : request.requestedPositionName ?? request.proposedPositionName ?? "미제공"} />
      <InformationRow label="신청일" value={formatDate(request.createdAt)} />
      <div className="relative before:absolute before:inset-x-0 before:top-0 before:h-px before:max-w-[524px] before:bg-grayscale-200 pt-[17px]">
        <dt className="text-sm font-medium leading-5 text-grayscale-600">전달 메시지</dt>
        <dd className={`mt-4 min-h-[69px] border border-grayscale-200 bg-white p-[11px] text-sm font-medium leading-5 whitespace-pre-wrap text-grayscale-700 wrap-anywhere ${signupSuccess ? "rounded-xl" : "rounded-lg"}`}>{request.message || "없음"}</dd>
      </div>
    </dl>
    {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
    <div className={`grid gap-2 ${signupSuccess ? "mt-12 sm:grid-cols-2" : "mt-[30px]"}`}>
      <Button className="h-16 w-full!" disabled={pending && cancelling} onClick={pending ? onCancel : onStartAgain} size="xxl" variant="gray">
        {pending ? cancelling ? "소속 신청 취소 중..." : "소속 신청 취소하기" : "다른 회사 찾기"}
      </Button>
      {signupSuccess && <Link inert={cancelling} href={preview ? "/preview/bids" : "/bids"} className="flex h-16 items-center justify-center rounded-2xl bg-primary-400 text-lg font-bold leading-[25px] text-white">입찰공고 보러가기</Link>}
    </div>
    {rejected && <p className="mt-4 flex items-center justify-center gap-2 text-lg font-medium leading-[25px] text-grayscale-600">궁금한점이 있나요?<Link href={preview ? "/preview/qna" : "/qna"} className="font-semibold text-grayscale-700 underline">메이트에 문의하기</Link></p>}
  </div>;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const { year, month, day } = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${year.padStart(4, "0")}.${month}.${day}`;
}
