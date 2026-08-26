import { Button, ButtonLink } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import type {
  CompanyMembershipCompanySummaryResponse,
  CompanySearchPageResponse,
} from "@/data/company-membership/api-types";

export function CompanySearchResults({
  onPageChange,
  onSelect,
  page,
}: {
  readonly onPageChange: (page: number) => void;
  readonly onSelect: (company: CompanyMembershipCompanySummaryResponse) => void;
  readonly page: CompanySearchPageResponse;
}) {
  if (page.content.length === 0) {
    return (
      <div className="mt-6 rounded-2xl bg-grayscale-50 p-7 text-center">
        <p className="type-body-2 text-grayscale-800">검색한 회사를 찾지 못했어요.</p>
        <p className="mt-2 type-body-8 text-grayscale-600">
          사업자번호를 다시 확인하거나 새 회사를 등록해 주세요.
        </p>
        <ButtonLink className="mt-5" href="/auth/company/register" size="lg">
          회사 등록하기
        </ButtonLink>
      </div>
    );
  }

  return (
    <section className="mt-7" aria-label="회사 검색 결과">
      <p className="type-body-8 text-grayscale-600">
        총 {page.totalElements.toLocaleString("ko-KR")}개 회사를 찾았어요.
      </p>
      <ul className="mt-3 space-y-3">
        {page.content.map((company) => (
          <li
            className="flex items-center justify-between gap-5 rounded-xl border border-grayscale-200 bg-white px-5 py-4"
            key={company.companyId}
          >
            <CompanySummary company={company} />
            <Button onClick={() => onSelect(company)} size="sm" variant="secondary">
              소속 신청
            </Button>
          </li>
        ))}
      </ul>
      {page.totalPages > 1 ? (
        <div className="mt-6 flex justify-center">
          <Pagination
            onPageChange={(nextPage) => onPageChange(nextPage - 1)}
            page={page.page + 1}
            totalPages={page.totalPages}
          />
        </div>
      ) : null}
    </section>
  );
}

export function CompanySummary({
  company,
}: {
  readonly company: CompanyMembershipCompanySummaryResponse;
}) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="type-body-2 text-grayscale-800">{company.companyName}</strong>
        <span
          className={`rounded-full px-2.5 py-1 type-caption-2 ${
            company.verificationStatus === "VERIFIED"
              ? "bg-success-surface text-success"
              : "bg-grayscale-100 text-grayscale-600"
          }`}
        >
          {verificationStatusLabel(company.verificationStatus)}
        </span>
      </div>
      <p className="mt-1 type-body-8 text-grayscale-600">
        {formatBusinessNumber(company.businessNumber)}
        <span aria-hidden className="mx-2 text-grayscale-300">·</span>
        {company.baseAddress?.trim() || "지역 미제공"}
      </p>
    </div>
  );
}

function formatBusinessNumber(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length === 10
    ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`
    : value;
}

function verificationStatusLabel(
  status: CompanyMembershipCompanySummaryResponse["verificationStatus"],
): string {
  return {
    VERIFIED: "인증",
    UNVERIFIED: "미인증",
    LEGACY: "기존 회사",
  }[status];
}
