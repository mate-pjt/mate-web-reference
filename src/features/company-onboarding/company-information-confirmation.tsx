import Image from "@/components/ui/figma-image";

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
  browseHref = "/bids",
  basicInformationSourceLabel,
  company,
  differenceNotice,
  description,
  onConfirm,
  onReupload,
  alternativeHref = "/auth/company/register/business-number",
  alternativeLabel = "사업자번호로 조회",
  reuploadLabel = "재업로드",
  fromBusinessNumber = false,
  showEnrichmentFields = true,
  showAlternative = true,
  confirmDisabled = false,
  confirmLabel = "다음",
  submitting = false,
  registrationStep = false,
  hideActions = false,
}: {
  readonly browseHref?: string;
  readonly basicInformationSourceLabel?: string;
  readonly company: CompanyInformationView;
  readonly differenceNotice?: string | null;
  readonly description?: string;
  readonly onConfirm?: () => void;
  readonly onReupload?: () => void;
  readonly alternativeHref?: string;
  readonly alternativeLabel?: string;
  readonly reuploadLabel?: string;
  readonly fromBusinessNumber?: boolean;
  readonly showEnrichmentFields?: boolean;
  readonly showAlternative?: boolean;
  readonly confirmDisabled?: boolean;
  readonly confirmLabel?: string;
  readonly submitting?: boolean;
  readonly registrationStep?: boolean;
  readonly hideActions?: boolean;
}) {
  const showIndustry = showEnrichmentFields && (!fromBusinessNumber || Boolean(company.primaryIndustryName?.trim()));
  const telephone = showEnrichmentFields ? <Information label="전화번호" value={company.telephoneNumber} /> : null;
  return (
    <div>
      <div className="rounded-2xl bg-grayscale-50 p-6" title={registrationStep ? [basicInformationSourceLabel, description].filter(Boolean).join(" · ") : undefined}>
        {basicInformationSourceLabel && !registrationStep ? (
          <p className="mb-4 type-caption-1 text-primary-500">{basicInformationSourceLabel}</p>
        ) : null}
        <div className={`items-center gap-2 rounded-lg bg-grayscale-900 px-3 py-2 text-base leading-[22px] text-white ${fromBusinessNumber ? "flex w-fit font-bold" : "inline-flex font-semibold"}`}>
          <Image aria-hidden alt="" unoptimized height={24} src="/icon/24dp/company.svg" width={24} />
          {company.companyName ?? "회사명 미제공"}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-[47px] gap-y-4">
          <Information label="대표자명" value={company.representativeName} />
          <Information label="사업자등록번호" value={formatBusinessNumber(company.businessNumber)} />
          {showIndustry ? <Information label="주력업종" value={company.primaryIndustryName} /> : null}
          <Information label="주소" value={company.address} />
          {showIndustry ? telephone : null}
          {fromBusinessNumber
            ? <Information label="개업일" value={company.openingDate?.trim() || "-"} />
            : <Information label="설립일" value={company.openingDate?.match(/^\d{4}-\d{2}/) ? `${company.openingDate.slice(0, 4)}년 ${Number(company.openingDate.slice(5, 7))}월 설립` : company.openingDate} />}
          {!showIndustry ? telephone : null}
          {company.issueDate !== undefined ? (
            <Information label="증명 발급일" value={company.issueDate} />
          ) : null}
        </dl>
      </div>

      {description && !registrationStep ? <p className="mt-4 type-body-8 text-grayscale-600">{description}</p> : null}
      {differenceNotice ? (
        <p className="mt-4 rounded-xl bg-primary-100 px-5 py-4 type-body-8 text-primary-800" role="status">
          {differenceNotice}
        </p>
      ) : null}

      {hideActions ? null : registrationStep ? <Button className="mt-[30px] h-16 w-full rounded-2xl" disabled={confirmDisabled || submitting} onClick={onConfirm} size="lg">{submitting ? "처리 중..." : confirmLabel}</Button> : <><div className={`mt-6 grid gap-3 ${showAlternative ? "grid-cols-3" : "grid-cols-2"}`}>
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
      <ButtonLink className="mt-3 w-full" href={browseHref} size="lg" variant="text_gray">
        회사 등록 없이 입찰공고 둘러보기
      </ButtonLink>
      </>}
    </div>
  );
}

function Information({ label, value }: { readonly label: string; readonly value: string | null }) {
  return (
    <div>
      <dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt>
      <dd className="mt-1 text-base font-semibold leading-[22px] text-grayscale-900">{value?.trim() || "미제공"}</dd>
    </div>
  );
}

function formatBusinessNumber(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length === 10 ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}` : value;
}
