import Image from "@/components/ui/figma-image";
import { Button, ButtonLink } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import type { CompanyMembershipCompanySummaryResponse, CompanySearchPageResponse } from "@/data/company-membership/api-types";

export function CompanySearchEmpty({ searched = false }: { readonly searched?: boolean }) {
  return <div className="mt-6 rounded-2xl bg-grayscale-50 p-6 text-center">
    <Image unoptimized src={searched ? "/icon/24dp/warning.svg" : "/icon/figma/no-result.png"} width={80} height={80} alt="" className="mx-auto" />
    <p className="mt-4 text-lg font-bold leading-[25px] text-grayscale-900">{searched ? "검색한 회사를 찾지 못했어요." : "우리 회사, 아직 등록 전인가요?"}</p>
    <p className="mt-2 text-sm font-medium leading-5 text-grayscale-600">{searched ? "사업자등록번호를 다시 확인하거나 새 회사를 등록해 주세요." : "지금 직접 우리 회사를 등록할 수 있어요."}</p>
    <ButtonLink className="mt-6 h-[38px] rounded-lg px-4 text-base font-semibold" href="/auth/company/register" size="sm">회사 등록하기</ButtonLink>
  </div>;
}

export function CompanySearchResults({ onPageChange, onSelect, page }: {
  readonly onPageChange: (page: number) => void;
  readonly onSelect: (company: CompanyMembershipCompanySummaryResponse) => void;
  readonly page: CompanySearchPageResponse;
}) {
  if (page.content.length === 0) return <CompanySearchEmpty searched />;
  return <section className="mt-6" aria-label="회사 검색 결과">
    <p className="sr-only">총 {page.totalElements.toLocaleString("ko-KR")}개 회사를 찾았어요.</p>
    <ul className="space-y-3">{page.content.map(company => <li className="flex items-center justify-between gap-4 rounded-2xl border border-grayscale-200 bg-white p-[19px]" key={company.companyId}>
      <CompanySummary company={company} />
      <Button className="h-10 shrink-0 rounded-lg bg-primary-50 px-4 text-base font-semibold text-primary-400" onClick={() => onSelect(company)} size="sm" variant="secondary">통합 요청</Button>
    </li>)}</ul>
    {page.totalPages > 1 && <div className="mt-6 flex justify-center"><Pagination onPageChange={nextPage => onPageChange(nextPage - 1)} page={page.page + 1} totalPages={page.totalPages} /></div>}
  </section>;
}

export function CompanySummary({ company }: { readonly company: CompanyMembershipCompanySummaryResponse }) {
  return <div className="flex min-w-0 items-center gap-4">
    <Image unoptimized src="/icon/24dp/company.svg" width={48} height={48} alt="" className="shrink-0" />
    <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong className="text-lg font-bold leading-[25px] text-grayscale-900">{company.companyName}</strong><span className={`rounded-md px-2 py-1 text-sm font-semibold leading-5 ${company.verificationStatus === "VERIFIED" ? "bg-[#eeffeb] text-[#24c304]" : "bg-grayscale-100 text-grayscale-600"}`}>{verificationStatusLabel(company.verificationStatus)}</span></div>
      <p className="mt-1 text-sm font-medium leading-5 text-grayscale-600">{formatBusinessNumber(company.businessNumber)} · {company.baseAddress?.trim() || "지역 미제공"}</p></div>
  </div>;
}

function formatBusinessNumber(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length === 10 ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}` : value;
}
function verificationStatusLabel(status: CompanyMembershipCompanySummaryResponse["verificationStatus"]): string {
  return { VERIFIED: "인증", UNVERIFIED: "미인증", LEGACY: "기존 회사" }[status];
}
