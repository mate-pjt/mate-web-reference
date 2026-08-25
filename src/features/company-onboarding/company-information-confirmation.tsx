import Image from "next/image";

import { Button, ButtonLink } from "@/components/ui/button";

export type CompanyInformationView = {
  readonly companyName: string | null;
  readonly businessNumber: string;
  readonly representativeName: string | null;
  readonly primaryIndustryName: string | null;
  readonly address: string | null;
  readonly telephoneNumber: string | null;
  readonly openingDate: string | null;
  readonly issueDate?: string | null;
};

export function CompanyInformationConfirmation({
  company,
  description,
  onConfirm,
  onReupload,
  alternativeHref = "/auth/company/register/business-number",
  alternativeLabel = "사업자번호로 조회",
  reuploadLabel = "재업로드",
  showAlternative = true,
  confirmDisabled = false,
  confirmLabel = "다음",
  submitting = false,
}: {
  readonly company: CompanyInformationView;
  readonly description?: string;
  readonly onConfirm?: () => void;
  readonly onReupload?: () => void;
  readonly alternativeHref?: string;
  readonly alternativeLabel?: string;
  readonly reuploadLabel?: string;
  readonly showAlternative?: boolean;
  readonly confirmDisabled?: boolean;
  readonly confirmLabel?: string;
  readonly submitting?: boolean;
}) {
  return (
    <div>
      <div className="rounded-2xl bg-grayscale-50 p-6">
        <div className="inline-flex items-center gap-2 rounded-lg bg-grayscale-800 px-4 py-2 type-body-2 text-white">
          <Image aria-hidden alt="" className="brightness-0 invert" height={20} src="/icon/24dp/company.svg" width={20} />
          {company.companyName ?? "회사명 미제공"}
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-10 gap-y-5">
          <Information label="대표자명" value={company.representativeName} />
          <Information label="사업자등록번호" value={formatBusinessNumber(company.businessNumber)} />
          <Information label="주력업종" value={company.primaryIndustryName} />
          <Information label="주소" value={company.address} />
          <Information label="전화번호" value={company.telephoneNumber} />
          <Information label="개업일" value={company.openingDate} />
          {company.issueDate !== undefined ? (
            <Information label="증명 발급일" value={company.issueDate} />
          ) : null}
        </dl>
      </div>

      {description ? <p className="mt-4 type-body-8 text-grayscale-600">{description}</p> : null}

      <div className={`mt-6 grid gap-3 ${showAlternative ? "grid-cols-3" : "grid-cols-2"}`}>
        {onReupload ? (
          <Button onClick={onReupload} size="lg" variant="secondary">{reuploadLabel}</Button>
        ) : (
          <ButtonLink href="/auth/company/register/document" size="lg" variant="secondary">
            재업로드
          </ButtonLink>
        )}
        {showAlternative ? (
          <ButtonLink href={alternativeHref} size="lg" variant="secondary">
            {alternativeLabel}
          </ButtonLink>
        ) : null}
        <Button disabled={confirmDisabled || submitting} onClick={onConfirm} size="lg">
          {submitting ? "처리 중..." : confirmLabel}
        </Button>
      </div>
      <ButtonLink className="mt-3 w-full" href="/bids" size="lg" variant="text_gray">
        회사 등록 없이 입찰공고 둘러보기
      </ButtonLink>
    </div>
  );
}

function Information({ label, value }: { readonly label: string; readonly value: string | null }) {
  return (
    <div>
      <dt className="type-body-8 text-grayscale-600">{label}</dt>
      <dd className="mt-1 type-body-2 text-grayscale-800">{value?.trim() || "미제공"}</dd>
    </div>
  );
}

function formatBusinessNumber(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length === 10 ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}` : value;
}
