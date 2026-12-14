import Image from "@/components/ui/figma-image";
import { Button } from "@/components/ui/button";
import { moneyLabel } from "@/data/company-profile/money";
import type { RegistrationManualProfile } from "@/data/company-profile/registration-manual-profile";
import type { CompanyProfileFactStatus, CompanyRegistrationProfileResponse } from "@/data/company-onboarding/api-types";
import { CompanyRegistrationStep } from "./company-registration-step";
import { companyTypes } from "./registration-company-types";
import "./registration-performance.css";

function factStatus(value: boolean | null): CompanyProfileFactStatus {
  return value === null ? "UNKNOWN" : value ? "YES" : "NO";
}

export function CompanyPublicProfileConfirmation({
  description = "확인되지 않은 실적과 인증 정보는 직접 입력하기에서 입력할 수 있어요.",
  onBack,
  onEdit,
  onConfirm,
  onRetry,
  fromBusinessNumber = false,
  profile,
  draft,
  showCompanyInformation = false,
  detailedLabels = false,
}: {
  readonly browseHref?: string;
  readonly description?: string;
  readonly onEdit?: () => void;
  readonly onBack: () => void;
  readonly onConfirm: () => void;
  readonly onRetry?: () => void;
  readonly fromBusinessNumber?: boolean;
  readonly profile: CompanyRegistrationProfileResponse;
  readonly draft?: RegistrationManualProfile | null;
  readonly showCompanyInformation?: boolean;
  readonly detailedLabels?: boolean;
}) {
  const retry = draft ? undefined : onRetry;
  const title = draft ? <>직접 입력하신<br />실적 정보를 확인해 주세요!</>
    : retry ? <>실적 정보를 불러오지 못했어요.<br />다시 올리거나 직접 입력해 주세요!</>
    : <>{profile.companyName || "우리 회사"}의<br />실적이 맞나요?</>;
  const assessment = draft?.amountKrw ? draft : profile.capability;
  const { amountKrw: amount, assessmentYear: year } = assessment;
  return (
    <div data-registration-performance={draft ? "summary" : "profile"} data-performance-lookup-failed={Boolean(onRetry)}
      data-number-performance={fromBusinessNumber ? retry ? "retry" : "confirmed" : undefined}>
      <CompanyRegistrationStep onBack={onBack} title={title} actions={
        <div className={onEdit ? "grid grid-cols-2 gap-2 [[data-company-entry=my]_&]:gap-2.5 [[data-company-entry=my]_&]:w-[calc(100%+2px)]" : "grid"}>
          {onEdit && <Button className="h-16" onClick={onEdit} size="lg" variant="gray">직접 입력하기</Button>}
          <Button className="h-16" onClick={retry ?? onConfirm} size="lg">{retry ? "다시 올리기" : "다음"}</Button>
        </div>
      }>
        {showCompanyInformation && (
          <dl className="mb-3 grid grid-cols-2 gap-3 rounded-2xl bg-grayscale-50 p-6">
            <ProfileInformation label="나라장터 주력 업종" source={profile.primaryIndustrySource} value={profile.primaryIndustry?.name} />
            <ProfileInformation label="공개 전화번호" source={profile.companyInformationSource === "NARA_COMPANY" ? profile.companyInformationSource : null} value={profile.telephoneNumber} />
          </dl>
        )}
        <div className="grid grid-cols-2 gap-[10px] [[data-company-entry=signup]_&]:mr-0.5 [[data-company-entry=documents]_&]:-translate-x-px [[data-company-entry=my]_&]:gap-4" title={description}>
          <ProfileFact icon="/icon/24dp/crane.svg" label={year ? `${String(year).slice(-2)}년 시공능력평가액` : "시공능력평가액"}
            source={draft?.amountKrw ? "USER_INPUT" : profile.capability.source} snapshot={draft?.amountKrw ? null : profile.capability.sourceSnapshotDate}
            amount value={amount === null || amount === "" ? "-" : moneyLabel(amount)} />
          <ProfileFact icon="/icon/figma/license.png" label={detailedLabels ? "대표면허 여부" : "대표면허"} source={draft ? "USER_INPUT" : profile.capability.source}
            value={statusLabel(draft ? factStatus(draft.representativeLicense) : profile.capability.representativeLicenseStatus, true)} />
          {companyTypes.map(([type, label, icon]) => {
            const fact = profile.certifications[type];
            const edited = draft?.certifications[type];
            return <ProfileFact key={type} icon={`/icon/figma/${icon}.png`} label={detailedLabels ? `${label} 인증여부` : label}
              source={edited === undefined ? fact.source : "USER_INPUT"} snapshot={edited === undefined ? fact.sourceSnapshotDate : null}
              value={statusLabel(edited === undefined ? fact.status : factStatus(edited))} />;
          })}
        </div>
      </CompanyRegistrationStep>
    </div>
  );
}

function statusLabel(status: CompanyProfileFactStatus, license = false) {
  if (status === "UNKNOWN") return "-";
  if (license) return status === "YES" ? "보유" : "미보유";
  return status === "YES" ? "해당" : "해당 없음";
}

function ProfileFact({ icon, label, value, source, snapshot, amount = false }: {
  icon: string; label: string; value: string; source: string | null; snapshot?: string | null; amount?: boolean;
}) {
  const unit = "억 원";
  return (
    <dl className={`rounded-2xl bg-grayscale-50 p-6 [[data-company-entry=my]_&]:min-h-[146px] ${amount ? "col-span-2" : ""}`}
      title={[sourceLabel(source), snapshot].filter(Boolean).join(" · ")}>
      <dt className="flex items-center gap-1 text-sm font-medium leading-5 text-grayscale-700 [[data-company-entry=my]_&]:text-base [[data-company-entry=my]_&]:leading-[22px]">
        <Image unoptimized src={icon} width={24} height={24} alt="" />{label}
      </dt>
      <dd className="mt-2.5 text-right text-base font-bold leading-[22px] text-grayscale-900 [[data-company-entry=my]_&]:mt-5 [[data-company-entry=my]_&]:text-2xl [[data-company-entry=my]_&]:leading-[34px]">
        {amount && value.endsWith(unit)
          ? <><span>{value.slice(0, -unit.length)}</span><span className="ml-0.5">{unit}</span></>
          : value}
      </dd>
      {amount && <dd className="text-right text-sm font-medium leading-5 text-grayscale-600">-</dd>}
    </dl>
  );
}

function ProfileInformation({
  label,
  source,
  value,
}: {
  readonly label: string;
  readonly source: string | null;
  readonly value?: string | null;
}) {
  return (
    <div className="rounded-xl bg-white p-4">
      <dt className="type-body-8 text-grayscale-600">{label}</dt>
      <dd className="mt-2 type-body-2 text-grayscale-900">{value?.trim() || "확인되지 않음"}</dd>
      {source ? <p className="mt-1 type-caption-3 text-grayscale-500">{sourceLabel(source)}</p> : null}
    </div>
  );
}

function sourceLabel(source: string | null | undefined): string | null {
  if (!source) return null;
  const labels: Readonly<Record<string, string>> = {
    G2B_REPORT: "조달청 공개자료",
    NARA_COMPANY: "나라장터 공개자료",
    NARA_REGISTERED_INDUSTRIES: "나라장터 공개자료",
    PUBLIC_PROCUREMENT_CONSTRUCTION_PERFORMANCE: "공공조달 공개자료",
    BUSINESS_REGISTRATION_CERTIFICATE: "사업자등록증명",
    USER_INPUT: "직접 입력",
  };
  return labels[source] ?? "공개자료";
}
