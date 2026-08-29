import { Button, ButtonLink } from "@/components/ui/button";
import type {
  CompanyCertificationType,
  CompanyProfileFactStatus,
  CompanyRegistrationProfileResponse,
} from "@/data/company-onboarding/api-types";

const certificationLabels: Readonly<Record<CompanyCertificationType, string>> = {
  WOMEN_OWNED: "여성기업 인증",
  DISABLED_OWNED: "장애인기업 인증",
  SOCIAL_ENTERPRISE: "사회적기업 인증",
};

export function CompanyPublicProfileConfirmation({
  description = "공개기관에서 확인되지 않은 값은 등록 후 회사 정보에서 보완할 수 있어요.",
  onBack,
  onConfirm,
  profile,
  showCompanyInformation = false,
}: {
  readonly description?: string;
  readonly onBack: () => void;
  readonly onConfirm: () => void;
  readonly profile: CompanyRegistrationProfileResponse;
  readonly showCompanyInformation?: boolean;
}) {
  return (
    <div>
      <h2 className="type-heading-7 text-grayscale-900">
        불러온 회사 정보와 실적이 맞는지 확인해 주세요
      </h2>
      <p className="mt-3 type-body-8 text-grayscale-600">
        {description}
      </p>

      {showCompanyInformation ? (
        <dl className="mt-6 grid grid-cols-2 gap-3 rounded-2xl bg-grayscale-50 p-6">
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

      <div className={`${showCompanyInformation ? "mt-3" : "mt-6"} rounded-2xl bg-grayscale-50 p-6`}>
        <div className="flex items-end justify-between gap-6">
          <div>
            <p className="type-body-7 text-grayscale-600">
              {profile.capability.assessmentYear
                ? `${profile.capability.assessmentYear}년 시공능력평가액`
                : "시공능력평가액"}
            </p>
            {profile.capability.source || profile.capability.sourceSnapshotDate ? (
              <p className="mt-1 type-caption-3 text-grayscale-500">
                {[
                  sourceLabel(profile.capability.source),
                  profile.capability.sourceSnapshotDate
                    ? `${profile.capability.sourceSnapshotDate} 기준`
                    : null,
                ].filter(Boolean).join(" · ")}
              </p>
            ) : null}
          </div>
          <strong className="type-heading-7 text-grayscale-900">
            {formatAmount(profile.capability.amountKrw)}
          </strong>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-3">
          <ProfileFact
            label="대표면허 여부"
            status={profile.capability.representativeLicenseStatus}
          />
          {(Object.keys(certificationLabels) as CompanyCertificationType[]).map((type) => (
            <ProfileFact
              key={type}
              label={certificationLabels[type]}
              source={profile.certifications[type].source}
              sourceSnapshotDate={profile.certifications[type].sourceSnapshotDate}
              status={profile.certifications[type].status}
            />
          ))}
        </dl>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button onClick={onBack} size="lg" variant="secondary">이전</Button>
        <Button onClick={onConfirm} size="lg">다음</Button>
      </div>
      <ButtonLink className="mt-3 w-full" href="/bids" size="lg" variant="text_gray">
        회사 등록 없이 입찰공고 둘러보기
      </ButtonLink>
    </div>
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
  label,
  source,
  sourceSnapshotDate,
  status,
}: {
  readonly label: string;
  readonly source?: string | null;
  readonly sourceSnapshotDate?: string | null;
  readonly status: CompanyProfileFactStatus;
}) {
  return (
    <div className="rounded-xl bg-white p-4">
      <dt className="type-body-8 text-grayscale-600">{label}</dt>
      <dd className="mt-2 type-body-2 text-grayscale-900">{factStatusLabel(status)}</dd>
      {source || sourceSnapshotDate ? (
        <p className="mt-1 type-caption-3 text-grayscale-500">
          {[sourceLabel(source), sourceSnapshotDate].filter(Boolean).join(" · ")}
        </p>
      ) : null}
    </div>
  );
}

function factStatusLabel(status: CompanyProfileFactStatus): string {
  if (status === "YES") return "해당";
  if (status === "NO") return "해당 없음";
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

function formatAmount(amountKrw: number | null): string {
  if (amountKrw === null) return "확인되지 않음";
  return `${new Intl.NumberFormat("ko-KR").format(amountKrw)}원`;
}
