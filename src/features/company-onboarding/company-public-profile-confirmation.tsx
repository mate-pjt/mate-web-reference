import Image from "@/components/ui/figma-image";
import { Button } from "@/components/ui/button";
import { moneyLabel } from "@/data/company-profile/money";
import { CompanyRegistrationStep } from "./company-registration-step";
import type {
  CompanyCertificationType,
  CompanyProfileFactStatus,
  CompanyRegistrationProfileResponse,
} from "@/data/company-onboarding/api-types";

const certificationLabels: Readonly<Record<CompanyCertificationType, string>> = {
  WOMEN_OWNED: "여성기업 인증여부",
  DISABLED_OWNED: "장애인기업 인증여부",
  SOCIAL_ENTERPRISE: "사회적기업 인증여부",
};

export function CompanyPublicProfileConfirmation({
  description = "확인되지 않은 실적과 인증 정보는 직접 수정하기에서 입력할 수 있어요.",
  onBack,
  onEdit,
  onConfirm,
  profile,
  showCompanyInformation = false,
}: {
  readonly browseHref?: string;
  readonly description?: string;
  readonly onEdit?: () => void;
  readonly onBack: () => void;
  readonly onConfirm: () => void;
  readonly profile: Omit<CompanyRegistrationProfileResponse, "capability"> & { capability: Omit<CompanyRegistrationProfileResponse["capability"], "amountKrw"> & { amountKrw: number | string | null } };
  readonly showCompanyInformation?: boolean;
}) {
  return (
    <CompanyRegistrationStep onBack={onBack} title={<>불러온 회사 정보와 실적이<br />모두 맞나요?</>} actions={
      <div className={`grid ${onEdit ? "w-[calc(100%+2px)] grid-cols-2 gap-[10px]" : "grid-cols-1"}`}>
        {onEdit ? <Button className="h-16 rounded-2xl" onClick={onEdit} size="lg" variant="gray">직접 수정하기</Button> : null}
        <Button className="h-16 rounded-2xl" onClick={onConfirm} size="lg">다음</Button>
      </div>
    }>
      {showCompanyInformation ? (
        <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-grayscale-50 p-6">
          <ProfileInformation
            label="나라장터 주력 업종"
            source={profile.primaryIndustrySource}
            value={profile.primaryIndustry?.name}
          />
          <ProfileInformation
            label="공개 전화번호"
            source={profile.companyInformationSource === "NARA_COMPANY"
              ? profile.companyInformationSource
              : null}
            value={profile.telephoneNumber}
          />
        </dl>
      ) : null}

      <div className={`${showCompanyInformation ? "mt-3" : ""} grid grid-cols-2 gap-4`} title={description}>
        <div className="col-span-2 min-h-[146px] rounded-2xl bg-grayscale-50 p-6" title={[sourceLabel(profile.capability.source), profile.capability.sourceSnapshotDate].filter(Boolean).join(" · ")}>
          <p className="flex items-center gap-1 text-base font-medium leading-[22px] text-grayscale-800"><Image unoptimized src="/icon/24dp/crane.svg" alt="" width={24} height={24} />{profile.capability.assessmentYear ? `${String(profile.capability.assessmentYear).slice(-2)}년 시공능력평가액` : "시공능력평가액"}</p>
          <p className="mt-5 text-right text-2xl font-bold leading-[34px] text-grayscale-900">{profile.capability.amountKrw === null ? "확인되지 않음" : moneyLabel(profile.capability.amountKrw)}</p>
          <p className="text-right text-sm font-medium leading-5 text-grayscale-600">-</p>
        </div>
        <ProfileFact icon="/icon/figma/license.png" label="대표면허 여부" status={profile.capability.representativeLicenseStatus} />
        {(Object.keys(certificationLabels) as CompanyCertificationType[]).map(type => <ProfileFact key={type} icon={`/icon/figma/${{ WOMEN_OWNED: "women", DISABLED_OWNED: "obstacle", SOCIAL_ENTERPRISE: "society" }[type]}.png`} label={certificationLabels[type]} source={profile.certifications[type].source} sourceSnapshotDate={profile.certifications[type].sourceSnapshotDate} status={profile.certifications[type].status} />)}
      </div>

    </CompanyRegistrationStep>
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

function ProfileFact({
  icon,
  label,
  source,
  sourceSnapshotDate,
  status,
}: {
  readonly label: string;
  readonly source?: string | null;
  readonly sourceSnapshotDate?: string | null;
  readonly status: CompanyProfileFactStatus;
  readonly icon: string;
}) {
  return (
    <dl className="min-h-[146px] rounded-2xl bg-grayscale-50 p-6" title={[sourceLabel(source), sourceSnapshotDate].filter(Boolean).join(" · ")}>
      <dt className="flex items-center gap-1 text-base font-medium leading-[22px] text-grayscale-800"><Image unoptimized src={icon} width={24} height={24} alt="" />{label}</dt>
      <dd className="mt-5 text-right text-2xl font-bold leading-[34px] text-grayscale-900">{factStatusLabel(status)}</dd>
    </dl>
  );
}

function factStatusLabel(status: CompanyProfileFactStatus): string {
  if (status === "YES") return "Y";
  if (status === "NO") return "N";
  return "확인되지 않음";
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
