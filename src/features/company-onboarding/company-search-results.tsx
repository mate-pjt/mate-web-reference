import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { Pagination } from "@/components/ui/pagination";
import type { CompanyMembershipCompanySummaryResponse as Company, CompanySearchPageResponse } from "@/data/company-membership/api-types";

const verificationLabel = { VERIFIED: "인증", UNVERIFIED: "미인증", LEGACY: "기존 회사" };
const verificationDetail = { VERIFIED: "사업자 인증 완료 기업", UNVERIFIED: "사업자 미인증 기업", LEGACY: "기존 회사" };

export function CompanySearchEmpty({ searched, my, onRegister }: { searched: boolean; my: boolean; onRegister?: () => void }) {
  const className = `inline-flex items-center font-semibold text-primary-700 ${my ? "h-[38px] text-base" : "h-8 text-sm"}`;
  const register = onRegister
    ? <button type="button" onClick={onRegister} className={className}>회사 등록하기</button>
    : <Link href="/auth/company/register" className={className}>회사 등록하기</Link>;
  if (!my && !searched) return (
    <p className="mt-auto mb-12 flex items-center justify-center gap-3 pr-3 text-sm font-medium text-grayscale-700">
      찾는 회사가 없나요?{register}
    </p>
  );
  return <div className={`text-center ${my ? "mt-12" : "mt-[50px]"}`}>
    <Image unoptimized src={searched ? "/icon/24dp/search_color.svg" : "/icon/figma/no-result.png"} width={80} height={80} alt="" className="mx-auto" />
    <p className="mt-4 text-lg font-bold leading-[25px]">{searched ? "검색한 회사를 찾지 못했어요." : "우리 회사, 아직 등록 전인가요?"}</p>
    <p className="mt-2 mb-6 text-sm font-medium leading-5 text-grayscale-600">{searched ? "사업자등록번호를 다시 확인하거나 새 회사를 등록해 주세요." : "지금 직접 우리 회사를 등록할 수 있어요."}</p>
    {register}
  </div>;
}

export function CompanySearchResults({ my, onPageChange, onSelect, page, selected }: {
  readonly my: boolean;
  readonly onPageChange: (page: number) => void;
  readonly onSelect: (companyId: number) => void;
  readonly page: CompanySearchPageResponse;
  readonly selected?: number;
}) {
  return <section className={`mt-6 overflow-y-auto [scrollbar-width:none] ${my ? "max-h-[405px]" : "max-h-[206px] pb-[30px] [mask-image:linear-gradient(black_calc(100%_-_30px),transparent)]"}`} aria-label="회사 검색 결과">
    <p className="sr-only">총 {page.totalElements.toLocaleString("ko-KR")}개 회사를 찾았어요.</p>
    <ul className="space-y-2">{page.content.map(company => {
      const checked = selected === company.companyId;
      return <li key={company.companyId}>
        <button type="button" aria-pressed={checked} onClick={() => onSelect(company.companyId)}
          className={`flex w-full items-center gap-4 rounded-2xl border-2 text-left focus-visible:-outline-offset-4 ${my ? "p-6" : "p-[15.5px]"} ${checked ? "border-primary-400" : "border-transparent"}`}>
          <Image unoptimized src={checked ? "/icon/24dp/check_circle.svg" : "/icon/24dp/check_circle_unselected.svg"} width={32} height={32} alt="" className="shrink-0" />
          <CompanyIdentity company={company} search={my ? "my" : "signup"} />
        </button>
      </li>;
    })}</ul>
    {page.totalPages > 1 && <div className="mt-6 flex justify-center"><Pagination onPageChange={nextPage => onPageChange(nextPage - 1)} page={page.page + 1} totalPages={page.totalPages} /></div>}
  </section>;
}

export function CompanySummary({ company, children }: { company: Company; children?: React.ReactNode }) {
  return <div className="rounded-2xl border border-grayscale-200 p-6 [[data-membership-status=pending]_&]:rounded-xl">
    <div className="flex items-center gap-6">
      <Image unoptimized src="/icon/24dp/company.svg" width={48} height={48} alt="" className="shrink-0" />
      <CompanyIdentity company={company} />
      {children}
    </div>
    <dl className="mt-4 space-y-4 border-t border-grayscale-200 pt-4">
      <InformationRow label="사업장 상태" value={verificationDetail[company.verificationStatus]} />
      <InformationRow label="업종" value={company.primaryIndustryName?.trim() || "미제공"} />
    </dl>
  </div>;
}

export function InformationRow({ label, value }: { label: string; value: string }) {
  return <div className="flex items-start justify-between gap-4">
    <dt className="shrink-0 text-sm font-medium leading-5 text-grayscale-600">{label}</dt>
    <dd className="text-right text-base font-semibold leading-[22px] wrap-anywhere">{value}</dd>
  </div>;
}

function CompanyIdentity({ company, search }: { company: Company; search?: "signup" | "my" }) {
  const digits = company.businessNumber.replace(/\D/g, "");
  const number = digits.length === 10
    ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${search === "signup" ? "*****" : digits.slice(5)}`
    : "미제공";
  const large = search === "my";
  return <div className="min-w-0 flex-1 wrap-anywhere">
    <div className="flex items-center gap-2">
      <strong className={large ? "text-lg leading-[25px]" : "text-base leading-[22px]"}>{company.companyName}</strong>
      <span className={`shrink-0 rounded-md px-2 py-1 text-sm font-semibold leading-5 ${company.verificationStatus === "VERIFIED" ? "bg-[#eeffeb] text-[#1fb601]" : "bg-grayscale-100 text-grayscale-600"}`}>{verificationLabel[company.verificationStatus]}</span>
    </div>
    <p className={`text-grayscale-600 ${search ? "mt-1 pl-1" : ""} ${large ? "text-base font-medium leading-[22px]" : search ? "text-sm font-semibold leading-5" : "text-sm font-medium leading-5"}`}>
      {number}{company.maskedRepresentativeName && <span className={search ? "ml-2" : "ml-1"}>· 대표 {company.maskedRepresentativeName}</span>}
    </p>
    <p className={`mt-1 font-medium text-grayscale-500 ${search ? "text-sm leading-5" : "text-xs leading-[17px]"}`}>{company.baseAddress?.trim() || "지역 미제공"}</p>
  </div>;
}
