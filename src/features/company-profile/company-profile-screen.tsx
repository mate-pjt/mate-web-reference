"use client";

import { formatCompanyDate } from "@/data/shared/company-date";
import { moneyLabel, wholeKrw } from "@/data/company-profile/money";
export { amountInputLabel, moneyLabel } from "@/data/company-profile/money";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { RightArrowIcon, CheckIcon } from "@/components/icons";
import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "@/lib/fixture-aware-router";
import { CompanyProfileEditDialog } from "./company-profile-dialogs";
import { CompanyCapabilityManager, type AssessmentChange } from "./company-profile-extra";
import { AssessmentEditor, EditorChoice } from "./company-assessment-editor";
import { profilePhotoFileError } from "@/data/company-profile/profile-photo";
import { ActionButton } from "@/components/ui/reference-controls";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { FigmaPageHeading } from "@/components/ui/figma-page";
import { companyPrimaryIndustries } from "@/data/company-profile/primary-industries";
import { basicInformationChanged, basicInformationDraft, openingDateLabel, type BasicInformationDraft } from "@/data/company-profile/basic-information";
import { CompanyBasicInformationEditor, editorFieldClass, EditorCard, EditorField, EditorHint, type IndustrySearch } from "./company-basic-information-editor";
import { CompanyDataStatusBadge } from "./company-data-status-badge";
import { dataStatusBadge } from "@/data/company-profile/data-status";
import type { CapabilityField, CapabilityWrite, CompanyBasicProfileResponse, CompanyConstructionCapabilityAssessmentsResponse, CompanyProfileDataStatus, CompanyProfileDataStatusesResponse, CompanyPublicCertificationsResponse, PreferredBidNoticeAmountRange, ProfileProposal, ProfileProposalValue } from "@/data/company-profile/api-types";

export type ProfilePresentation = { photo: string | null; industries: string[]; address: string; year: string; month: string };
export type ProfileScreenData = {
  presentation?: ProfilePresentation;
  basic: CompanyBasicProfileResponse;
  capabilities: CompanyConstructionCapabilityAssessmentsResponse | null;
  certifications: CompanyPublicCertificationsResponse | null;
  preference: PreferredBidNoticeAmountRange | null;
  proposals: readonly ProfileProposal[];
};
export type ProfileDraft = {
  presentation?: ProfilePresentation;
  /** 주력업종·주소·개업일 편집값. 실제 서버에서는 PUT /basic-information으로 저장한다. */
  basicInformation?: BasicInformationDraft;
  telephoneNumber: string;
  assessments: Record<string, CapabilityWrite>;
  firstAssessment?: CapabilityWrite;
  certifications: Record<string, boolean | null>;
  preference: PreferredBidNoticeAmountRange | null;
};
type AssessmentEdit = { original: CapabilityWrite; value: CapabilityWrite; version: number };
type ProfileEdits = Partial<Omit<ProfileDraft, "assessments" | "telephoneNumber">> & { assessments: Record<string, AssessmentEdit> };
type ProfileSubmission = ProfileDraft & { assessmentVersions: Record<string, number> };
export type SaveProfile = (draft: ProfileSubmission, saved: {
  basic(): void; contact(): void; assessment(id: string): void; certification(type: string): void; preference(): void;
}) => Promise<void>;

export const amountRanges: Record<PreferredBidNoticeAmountRange, string> = {
  BELOW_100_MILLION: "1억 원 미만", FROM_100_MILLION_TO_500_MILLION: "1억 원 ~ 5억 원",
  FROM_500_MILLION_TO_1_BILLION: "5억 원 ~ 10억 원", FROM_1_BILLION_TO_5_BILLION: "10억 원 ~ 50억 원",
  AT_LEAST_5_BILLION: "50억 원 이상", ANY: "금액 무관",
};
const editorAmountRanges = { ...amountRanges, BELOW_100_MILLION: "~ 1억 원 미만", ANY: "상관없어요" };
const certificationLabels: Record<string, string> = { WOMEN_OWNED: "여성기업", DISABLED_OWNED: "장애인기업", SOCIAL_ENTERPRISE: "사회적기업" };
export function profileDraft(data: ProfileScreenData, preview = false): ProfileDraft {
  return {
    telephoneNumber: preview ? "042-000-0000" : data.basic.telephoneNumber ?? "",
    assessments: Object.fromEntries(data.capabilities?.industries.flatMap(i => i.assessments.map(a => [a.assessmentId, { amountKrw: preview ? "120000000" : String(a.amountKrw), assessmentYear: a.assessmentYear, representativeLicense: a.representativeLicense }])) ?? []),
    certifications: Object.fromEntries(data.certifications?.items.map(c => [c.type, c.status === "UNKNOWN" ? null : c.status === "YES"]) ?? []),
    preference: data.preference,
  };
}
export function CompanyProfileScreen({ data, view = "dashboard", preview = false, busy = false, canEdit = true, canRefresh = true, canReview = true, message, onSave, onAssessmentsChanged, onSearchIndustries, onRefresh, onDecide, banner, onEditRequest, onUploadPhoto, tallMetrics = false, presentationLabels = {}, editConfirmationOpen: controlledEditOpen, onEditConfirmationOpenChange, updatesOpen: controlledUpdatesOpen, onUpdatesOpenChange, onDecisionsComplete, dataStatuses, reloadAction }: {
  /** 편집 화면에서 안내 문구 옆에 둘 "다시 불러오기" 버튼. */
  reloadAction?: ReactNode;
  onAssessmentsChanged?: (change?: AssessmentChange) => Promise<boolean>;
  data: ProfileScreenData; view?: "dashboard" | "detail" | "edit"; preview?: boolean; busy?: boolean; tallMetrics?: boolean;
  presentationLabels?: { refreshBanner?: string; refresh?: string; preferredAmount?: string; certificationTitles?: Record<string, string> };
  canEdit?: boolean; canRefresh?: boolean; canReview?: boolean; message?: string;
  banner?: "refresh" | "verify"; onEditRequest?: () => void;
  /** 편집 화면에서 고른 프로필 사진을 서버에 올리고, 사진 옆에 보여 줄 결과 문장을 돌려준다. */
  onUploadPhoto?: (file: File) => Promise<string>;
  onSave?: SaveProfile; onRefresh?: () => Promise<void>; onSearchIndustries?: IndustrySearch;
  onDecide?: DecisionHandler;
  editConfirmationOpen?: boolean; onEditConfirmationOpenChange?: (open: boolean) => void;
  updatesOpen?: boolean; onUpdatesOpenChange?: (open: boolean) => void;
  onDecisionsComplete?: (decision: "ACCEPT" | "REJECT") => void;
  /** 회사 정보 관리 화면에서만 넘긴다. 없으면 상태 배지를 그리지 않는다. */
  dataStatuses?: CompanyProfileDataStatusesResponse | null;
}) {
  const router = useRouter();
  const [localUpdatesOpen, setLocalUpdatesOpen] = useState(false);
  const updatesOpen = controlledUpdatesOpen ?? localUpdatesOpen;
  const setUpdatesOpen = onUpdatesOpenChange ?? setLocalUpdatesOpen;
  const [localEditOpen, setLocalEditOpen] = useState(false);
  const editConfirmationOpen = controlledEditOpen ?? localEditOpen;
  const setEditConfirmationOpen = onEditConfirmationOpenChange ?? setLocalEditOpen;
  const prefix = preview ? "/preview" : "";
  const basic = data.basic;
  const unverifiedDashboard = view === "dashboard" && basic.verificationStatus === "UNVERIFIED";
  const certificateHint = banner === "verify"
    ? "최근 30일 이내에 발급한 사업자등록증명서가 필요해요. 사업자등록증은 사용할 수 없어요."
    : undefined;
  const refreshLabel = presentationLabels.refresh ?? (
    editConfirmationOpen && basic.verificationStatus === "UNVERIFIED" ? "최신정보 불러오기" : "최신 정보 불러오기"
  );
  const assessments = data.capabilities?.industries.flatMap(i => i.assessments) ?? [];
  // 한 건은 면허 보유와 관계없이 표시하고, 여러 건이면 서버가 정한 대표 평가만 보여 준다.
  const summary = assessments.length === 1
    ? assessments[0]
    : assessments.find(a => a.assessmentId === data.capabilities?.representativeAssessmentId);
  const pending = data.proposals.filter(p => p.items.some(i => i.status === "PENDING"));
  if (view === "edit") return <ProfileEditor key={data.basic.companyId} onAssessmentsChanged={onAssessmentsChanged} data={data} busy={busy} preview={preview} message={message} reloadAction={reloadAction} onSave={onSave} onSearchIndustries={onSearchIndustries} onUploadPhoto={onUploadPhoto} />;
  const openingDate = data.presentation
    ? `${data.presentation.year}.${data.presentation.month.padStart(2, "0")}`
    : basic.openingDate;
  return <div>
    {view === "dashboard" ? <div className="mb-8 [&_h1]:leading-[45px] [&_header>p]:leading-[25px]"><FigmaPageHeading title={<>{basic.companyName} 사장님!<br />메이트에 오신 것을 환영해요!</>} description="우리 회사에 딱! 맞는 공고와 실시간 알림을 받아보세요." /></div> : <h1 className="mb-6 text-lg font-bold leading-[25px] text-grayscale-800">회사 정보 관리</h1>}
    {banner && <Link title={certificateHint} aria-description={certificateHint} href={banner === "verify" ? `${prefix}/my/documents` : `${prefix}/my/company`} className="mb-8 flex min-h-[86px] items-center gap-4 rounded-2xl bg-primary-1000 px-6 py-4 text-lg font-bold leading-[25px] text-white max-sm:grid max-sm:grid-cols-[32px_minmax(0,1fr)] max-sm:gap-y-1 max-sm:px-4">
      <Image loading="eager" src={`/icon/24dp/${banner === "verify" ? "documents" : "important"}.svg`} width={32} height={32} alt="" />
      <span>{banner === "verify"
        ? "사업자등록증명서를 첨부하여 인증받으면, 우리 회사 맞춤 입찰공고를 실시간으로 받을 수 있어요!"
        : presentationLabels.refreshBanner ?? "해가 바뀌어 새로워진 우리 회사 정보를 가장 최신 정보로 업데이트해 보세요!"}</span>
      <span className="ml-auto flex h-[38px] shrink-0 items-center gap-1 px-4 text-base font-semibold leading-[22px] text-[#bfd8fc] max-sm:col-span-2">{banner === "verify" ? "첨부하러가기" : "최신 정보 불러오기"}<RightArrowIcon className="size-4" /></span>
    </Link>}
    <div className={`flex flex-wrap items-center justify-between gap-5 ${view === "dashboard" ? "px-2" : ""}`}>

      <CompanyIdentity profile={basic} photo={data.presentation?.photo ?? basic.profilePhotoUrl} detail={view === "detail"} />
      <div className="flex flex-wrap gap-2">
        {view === "dashboard" ? <><Link href={`${prefix}/my/documents`} className="rounded-lg bg-primary-100 px-4 py-2 text-base font-semibold leading-[22px] text-primary-400">서류함</Link><Link href={`${prefix}/my/company`} className="rounded-lg bg-primary-400 px-4 py-2 text-base font-semibold leading-[22px] text-white">회사 정보 관리</Link></> : <>
          {canEdit ? <button disabled={busy} className="h-12 rounded-xl bg-primary-100 px-[18px] text-base font-semibold text-primary-400 disabled:opacity-50" onClick={() => onEditRequest ? onEditRequest() : setEditConfirmationOpen(true)}>직접 편집</button> : null}
          {canRefresh ? <ActionButton className="h-12 rounded-xl px-[18px] text-base! font-semibold!" disabled={busy} onClick={() => void onRefresh?.()}>{busy ? "최신 정보 확인 중…" : refreshLabel}</ActionButton> : null}
        </>}
      </div>
    </div>
    {message ? <p role="status" className="mt-5 rounded-lg bg-primary-100 p-4 text-sm text-grayscale-700">{message}</p> : null}
    {pending.length && canReview ? <button className="mt-6 flex w-full items-center justify-between rounded-xl bg-primary-100 p-4 text-left text-sm text-primary-500" onClick={() => setUpdatesOpen(true)}>새로 확인된 회사 정보가 있어요. 업데이트할 정보를 선택해 주세요.<span className="flex items-center gap-1">확인하기<RightArrowIcon className="size-4" /></span></button> : null}
    <dl className="mt-5 grid grid-cols-2 gap-4 p-6 md:grid-cols-3">
      <Info label="대표자명" value={basic.representativeName} /><Info label="사업자등록번호" value={formatBusinessNumber(basic.businessNumber)} />
      <Info label="주력업종" value={(data.presentation?.industries ?? companyPrimaryIndustries(basic).map(i => i.name)).join(" · ")} />
      <Info label="주소" value={data.presentation?.address ?? [basic.address?.baseAddress, basic.address?.detailAddress].filter(Boolean).join(" ")} /><Info label="전화번호" value={basic.telephoneNumber} />
      <Info label="개업일" value={openingDateLabel(openingDate)} />
    </dl>
    <div className={`relative mt-8 pt-[33px] before:absolute before:top-0 before:border-t before:border-grayscale-200 ${view === "detail" ? "before:-left-10 before:-right-10" : "before:left-6 before:right-6"}`}><div className={`grid gap-4 ${view === "detail" ? "sm:grid-cols-[494fr_542fr]" : "sm:grid-cols-[558fr_606fr]"}`}>
      <Metric amount tall={tallMetrics} icon="crane" title={`${summary?.assessmentYear ? `${String(summary.assessmentYear).slice(2)}년 ` : ""}시공능력평가액`} status={dataStatuses?.constructionCapability} value={summary ? moneyLabel(summary.amountKrw) : assessments.length ? "대표 평가 미선택" : "확인된 정보가 없어요"} />
      <Metric amount tall={tallMetrics} icon="bid_ing" title={presentationLabels.preferredAmount ?? "희망 입찰공고 금액"} value={data.preference ? amountRanges[data.preference] : "선택하지 않았어요"} />
    </div>
    <CertificationStatus status={dataStatuses?.publicCertification} />
    <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Metric icon="figma/license" title="대표면허" value={summary?.representativeLicense === true ? "보유" : summary?.representativeLicense === false ? "미보유" : "미확인"} />
      {Object.entries(certificationLabels).map(([type, label]) => {
        const status = data.certifications?.items.find(item => item.type === type)?.status;
        return <Metric key={type}
          icon={type === "SOCIAL_ENTERPRISE" ? "figma/society" : type === "WOMEN_OWNED" ? "figma/women" : "figma/obstacle"}
          title={unverifiedDashboard ? label : presentationLabels.certificationTitles?.[type] ?? label}
          value={status === "YES" ? "해당" : status === "NO" ? "해당 없음" : "미확인"} />;
      })}
    </div>
    </div>
    {view === "detail" && assessments.length > 1 ? <section className="mt-8"><h2 className="mb-4 font-semibold">업종별 시공능력평가액</h2><div className="divide-y divide-grayscale-100 rounded-xl bg-grayscale-50 px-6">{data.capabilities?.industries.map(i => i.assessments.map(a => <div key={a.assessmentId} className="flex justify-between gap-4 py-4 text-sm"><span>{i.industryName} · {a.assessmentSubjectName}</span><strong>{moneyLabel(a.amountKrw)}</strong></div>))}</div></section> : null}
    {updatesOpen && canReview ? <ProfileUpdates proposals={pending} multipleAssessments={assessments.length > 1} busy={busy} onClose={() => setUpdatesOpen(false)} onDecide={onDecide} onComplete={onDecisionsComplete} /> : null}
    {editConfirmationOpen && canEdit ? <CompanyProfileEditDialog onClose={() => setEditConfirmationOpen(false)} onConfirm={() => { setEditConfirmationOpen(false); router.push(`${prefix}/my/company/edit`); }} /> : null}
  </div>;
}

function CompanyAvatar({ verified, photo }: { verified: boolean; photo?: string | null }) {
  return <div className={`grid size-20 shrink-0 place-items-center rounded-full ${verified ? "bg-grayscale-50" : "bg-grayscale-300"}`}>{photo ? <div role="img" aria-label="회사 프로필" className="size-20 rounded-full bg-cover bg-center" style={{ backgroundImage: `url("${photo}")` }} /> : <Image unoptimized loading="eager" src={verified ? "/icon/24dp/ceo.svg" : "/icon/figma/company-unverified.png"} width={verified ? 60 : 80} height={verified ? 60 : 80} alt="회사 프로필" />}</div>;
}
function CompanyIdentity({ profile, photo, detail = false }: { profile: CompanyBasicProfileResponse; photo?: string | null; detail?: boolean; }) {
  const verified = profile.verificationStatus === "VERIFIED";
  return <div className={`flex items-center ${detail ? "gap-6" : "gap-5"}`}><CompanyAvatar verified={verified} photo={photo} /><div><div className={`flex gap-2 ${detail ? "items-center" : "flex-col items-start"}`}><h2 className="text-2xl font-bold leading-[34px] text-grayscale-800">{profile.companyName}</h2><span className={`rounded-md px-2 py-1 text-sm font-semibold leading-5 ${verified ? "bg-[#eeffeb] text-[#24c304]" : "bg-grayscale-50 text-grayscale-700"}`}>{verified ? "인증" : "인증필요"}</span></div>
    {detail && <p className="mt-2 text-sm font-medium leading-5 text-grayscale-600">최근 업데이트 {formatCompanyDate(profile.updatedAt).replaceAll("-", ".")}</p>}
  </div></div>;
}
function Info({ label, value }: { label: string; value: string | null | undefined }) {
  return <div><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 text-base font-semibold leading-[22px] text-[#343a40]">{value || "아직 등록되지 않았어요"}</dd></div>;
}
/** 세 공공 인증 카드는 한 묶음이라 카드마다 붙이지 않고 카드 묶음 위에 상태 하나만 보여 준다. */
function CertificationStatus({ status }: { status: CompanyProfileDataStatus | null | undefined }) {
  if (!dataStatusBadge(status)) return null;
  return <div className="mt-4 flex items-center gap-2 text-sm font-medium leading-5 text-grayscale-600">공공 인증<CompanyDataStatusBadge status={status} /></div>;
}
function Metric({ icon, title, value, tall = false, amount = false, status }: { icon: string; title: string; value: string; tall?: boolean; amount?: boolean; status?: CompanyProfileDataStatus | null }) {
  const range = amount ? /^([\d,.]+)억 원(?: ~ ([\d,.]+)억 원)?$/.exec(value) : null;
  return <div className={`${tall ? "min-h-[146px]" : "min-h-[126px]"} rounded-2xl bg-grayscale-50 p-6`}><div className="flex h-6 items-center gap-1 text-base font-medium leading-[22px] text-grayscale-700"><Image unoptimized loading="eager" src={icon.startsWith("figma/") ? `/icon/${icon}.png` : `/icon/24dp/${icon}.svg`} width={24} height={24} alt="" />{title}<CompanyDataStatusBadge status={status} className="ml-1" /></div><p className="mt-5 text-right text-2xl font-bold leading-[34px]">
    {range ? <span className="inline-flex items-center gap-1">
      <span className="inline-flex gap-0.5"><span>{range[1]}</span><span>억 원</span></span>
      {range[2] && <><span> ~ </span><span className="inline-flex gap-0.5"><span>{range[2]}</span><span>억 원</span></span></>}
    </span> : value}
  </p></div>;
}

function sameAssessment(value: CapabilityWrite, other: CapabilityWrite, reloaded = false) {
  // 입력 중에는 원문을 유지한다. 재조회할 때만 앞의 0을 빼되 빈칸과 0은 구분한다.
  const amount = (text: string) => reloaded ? text.replace(/^0+(?=\d)/, "") : text;
  return amount(value.amountKrw) === amount(other.amountKrw) && value.assessmentYear === other.assessmentYear && value.representativeLicense === other.representativeLicense;
}

function ProfileEditor({ data, preview, busy, message, reloadAction, onSave, onSearchIndustries, onUploadPhoto, onAssessmentsChanged }: {
  data: ProfileScreenData; preview: boolean; busy: boolean; message?: string; reloadAction?: ReactNode; onAssessmentsChanged?: (change?: AssessmentChange) => Promise<boolean>;
  onSave?: SaveProfile; onSearchIndustries?: IndustrySearch; onUploadPhoto?: (file: File) => Promise<string>;
}) {
  const [editedBasic, setEditedBasic] = useState<{ source: CompanyBasicProfileResponse; input: BasicInformationDraft; changes: Partial<BasicInformationDraft> }>();
  const form = basicInformationDraft(data.basic);
  const initial = preview && data.presentation ? { ...form, openingYear: data.presentation.year, openingMonth: data.presentation.month } : form;
  const basic = editedBasic?.source === data.basic ? editedBasic.input : { ...initial, ...editedBasic?.changes };
  function setBasic(next: BasicInformationDraft) {
    // 서버가 업종을 코드순으로 돌려줘도 목록이 같으면 서버 순서를 쓰고 대표 업종은 따로 비교한다.
    const codes = new Set(initial.industries.map(item => item.code));
    const sameIndustries = codes.size === next.industries.length && next.industries.every(item => codes.has(item.code));
    const input = sameIndustries ? { ...next, industries: initial.industries } : next;
    const changes = Object.entries(input).filter(([key, value]) =>
      key === "baseAddress" || key === "detailAddress" || key === "zipCode"
        ? input[key].trim() !== initial[key].trim()
        : value !== initial[key as keyof BasicInformationDraft]);
    setEditedBasic({ source: data.basic, input, changes: Object.fromEntries(changes) });
  }
  const [contact, setContact] = useState<{ source: CompanyBasicProfileResponse; input: string }>();
  const [edits, setEdits] = useState<ProfileEdits>({ assessments: {} });
  const [photo, setPhoto] = useState(data.presentation?.photo ?? null);
  const [photoMessage, setPhotoMessage] = useState(""), [photoBusy, setPhotoBusy] = useState(false);
  const [dialog, setDialog] = useState<"cancel" | "manage" | null>(null);
  const [pendingAddition, setPendingAddition] = useState(false);
  const verified = data.basic.verificationStatus === "VERIFIED";
  const [lastCertifications, setLastCertifications] = useState(data.certifications);
  if (data.certifications && data.certifications !== lastCertifications) setLastCertifications(data.certifications);
  const [lastCapabilities, setLastCapabilities] = useState(data.capabilities);
  const assessmentsReloaded = data.capabilities !== lastCapabilities;
  if (assessmentsReloaded) setLastCapabilities(data.capabilities);
  const original = profileDraft({ ...data, certifications: data.certifications ?? lastCertifications });
  // 저장 응답이 끊겨도 재조회로 확인된 항목은 다음 조회에서 다른 창의 변경을 덮지 않는다.
  if (!preview && editedBasic && editedBasic.source !== data.basic) setBasic(basic);
  if (!preview && contact && contact.source !== data.basic && contact.input.trim() === original.telephoneNumber.trim()) setContact(undefined);
  const finishedAssessments = Object.keys(edits.assessments).filter(id => data.capabilities &&
    (!original.assessments[id] || (!preview && sameAssessment(edits.assessments[id].value, original.assessments[id], assessmentsReloaded))));
  const registered = edits.firstAssessment && Object.keys(original.assessments).length > 0;
  // 기업 유형을 읽지 못했을 때 보여 주는 이전 목록은 저장 확인에 쓰지 않는다.
  const confirmedTypes = Object.keys(edits.certifications ?? {}).filter(type =>
    !preview && data.certifications && edits.certifications?.[type] === original.certifications[type]);
  const confirmedPreference = !preview && edits.preference && edits.preference === original.preference;
  if (finishedAssessments.length || registered || confirmedTypes.length || confirmedPreference) {
    const next = { ...edits, assessments: { ...edits.assessments }, certifications: { ...edits.certifications } };
    for (const id of finishedAssessments) delete next.assessments[id];
    for (const type of confirmedTypes) delete next.certifications[type];
    if (registered) delete next.firstAssessment;
    if (confirmedPreference) delete next.preference;
    setEdits(next);
  }
  // 직접 수정한 항목만 재조회 결과에 덮어쓴다. 실적은 편집을 시작한 버전에 묶는다.
  const contactChanged = contact && contact.input.trim() !== (contact.source.telephoneNumber ?? "").trim();
  const draft: ProfileDraft = {
    ...original, ...edits,
    telephoneNumber: contactChanged ? contact.input.trim() : original.telephoneNumber,
    preference: edits.preference ?? original.preference,
    certifications: { ...original.certifications, ...edits.certifications },
    assessments: Object.fromEntries(Object.entries(original.assessments).map(([id, value]) => [id, edits.assessments[id]?.value ?? value])),
  };
  const basicChanged = preview && data.presentation
    ? basicInformationChanged(data.basic, { ...basic, openingYear: "", openingMonth: "" }) || basic.openingYear !== data.presentation.year || basic.openingMonth !== data.presentation.month
    : basicInformationChanged(data.basic, basic);
  const changed = basicChanged || JSON.stringify(draft) !== JSON.stringify(original) || photo !== (data.presentation?.photo ?? null);
  const locked = busy || photoBusy;
  const missingAssessments = !data.capabilities && (Boolean(edits.firstAssessment) || Object.keys(edits.assessments).length > 0);
  const missingCertifications = !data.certifications && Object.keys(edits.certifications ?? {}).length > 0;
  const disabled = locked || !onSave || (verified && !changed) || missingAssessments || missingCertifications;
  const assessments = data.capabilities?.industries.flatMap(i => i.assessments.map(a => ({ ...a, industryName: i.industryName }))) ?? [];
  const primary = basic.industries.find(i => i.code === basic.primaryIndustryCode);
  const certifications = Object.keys(draft.certifications);
  const none = certifications.every(type => draft.certifications[type] === false);
  function changeCertifications(next: ProfileDraft["certifications"]) {
    const changes = Object.entries(next).filter(([type, value]) => value !== original.certifications[type]);
    setEdits({ ...edits, certifications: Object.fromEntries(changes) });
  }
  function changeAssessment(id: string, version: number, value: CapabilityWrite) {
    const changes = { ...edits.assessments };
    const before = changes[id]?.original ?? original.assessments[id];
    if (sameAssessment(value, before)) {
      delete changes[id];
    } else {
      changes[id] = { original: before, value, version: changes[id]?.version ?? version };
    }
    setEdits({ ...edits, assessments: changes });
  }
  async function upload(file: File) {
    setPhotoBusy(true); setPhotoMessage("");
    try {
      if (onUploadPhoto) { setPhotoMessage(await onUploadPhoto(file)); return; }
      const error = profilePhotoFileError(file);
      if (error) { setPhotoMessage(error); return; }
      const reader = new FileReader();
      await new Promise<void>((resolve, reject) => {
        reader.onload = () => { setPhoto(String(reader.result)); resolve(); };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    } catch { setPhotoMessage("사진을 불러오지 못했어요."); }
    finally { setPhotoBusy(false); }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (disabled || dialog) return;
    const presentation = preview ? {
      photo, industries: [primary, ...basic.industries.filter(i => i !== primary)].flatMap(i => i ? [i.name] : []),
      address: [basic.baseAddress, basic.detailAddress].filter(Boolean).join(" "), year: basic.openingYear, month: basic.openingMonth,
    } : undefined;
    const assessmentVersions = Object.fromEntries(Object.entries(edits.assessments).map(([id, edit]) => [id, edit.version]));
    await onSave?.({ ...draft, assessmentVersions, presentation, basicInformation: basic }, {
      basic: () => setEditedBasic(undefined),
      contact: () => setContact(undefined),
      preference: () => setEdits(current => ({ ...current, preference: undefined })),
      certification: type => setEdits(current => {
        const certifications = { ...current.certifications };
        delete certifications[type];
        return { ...current, certifications };
      }),
      assessment: id => setEdits(current => {
        const assessments = { ...current.assessments };
        delete assessments[id];
        return { ...current, assessments };
      }),
    });
  }
  const manageButton = <button type="button" className="shrink-0 text-sm underline opacity-0 group-hover:opacity-100 focus:opacity-100 disabled:text-grayscale-500 [@media(hover:none)]:opacity-100"
            disabled={locked || !onSave || Boolean(draft.firstAssessment)} onClick={() => setDialog("manage")}>실적 항목 추가·삭제</button>;
  return <>
    <form className="text-grayscale-700" onSubmit={save}>
      <fieldset className="mx-auto flex w-full max-w-[800px] min-w-0 flex-col gap-4 px-5 [&_:is(button,input,select)]:scroll-mb-32" disabled={busy}>
        <legend className="sr-only">회사 정보 직접 편집</legend>
        <EditorCard title="기본 정보" heading>
          <div className="flex flex-wrap items-center gap-6">
            <CompanyAvatar verified={verified} photo={preview ? photo : data.basic.profilePhotoUrl} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-2xl font-bold leading-[34px] text-[#343a40]">{data.basic.companyName}</h3>
                <span className={`rounded-md px-2 py-1 text-sm font-semibold leading-5 ${verified ? "bg-[#eeffeb] text-[#24c304]" : "bg-grayscale-50"}`}>{verified ? "인증" : "인증필요"}</span>
              </div>
              <p className="mt-1 text-sm font-medium leading-5 text-grayscale-600">최근 업데이트 {data.basic.updatedAt.slice(0, 10).replaceAll("-", ".")}</p>
            </div>
            <label title={preview ? "JPG, PNG 파일 (최대 5MB)" : "프로필 사진은 고르는 즉시 저장돼요. JPG, PNG 파일 (최대 5MB)"}
              className="ml-auto flex h-12 cursor-pointer items-center rounded-xl bg-grayscale-50 px-[18px] font-semibold leading-[22px] focus-within:outline-2">
              {photoBusy ? "사진 올리는 중…" : "사진 바꾸기"}
              {!preview && <span className="sr-only">프로필 사진은 고르는 즉시 저장돼요.</span>}
              {(preview || onUploadPhoto) && <input aria-label="회사 프로필 사진" type="file" accept="image/png,image/jpeg" className="sr-only" disabled={locked}
                onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void upload(file); }} />}
            </label>
          </div>
          {photoMessage && <p role="status" aria-label="프로필 사진 상태" className="text-sm font-medium">{photoMessage}</p>}
          <div className="space-y-4">
            <EditorField label="회사명"><input aria-label="회사명" className={editorFieldClass} value={data.basic.companyName} disabled /></EditorField>
            <EditorField label="사업자등록번호"><input aria-label="사업자등록번호" className={editorFieldClass} value={formatBusinessNumber(data.basic.businessNumber)} disabled /></EditorField>
            <EditorField label="대표자명"><input aria-label="대표자명" className={editorFieldClass} value={data.basic.representativeName ?? ""} disabled /></EditorField>
          </div>
          <EditorHint>사업자 인증으로 확인된 정보라 바꿀 수 없어요.</EditorHint>
        </EditorCard>
        <CompanyBasicInformationEditor draft={basic} onChange={setBasic} onSearchIndustries={onSearchIndustries} preview={preview}
          telephone={<EditorField label="전화번호"><input aria-label="전화번호" type="tel" maxLength={30} className={editorFieldClass}
            value={contact?.source === data.basic ? contact.input : draft.telephoneNumber}
            onChange={e => setContact({ source: data.basic, input: e.target.value })} /></EditorField>} />
        {assessments.map((item, index) => <AssessmentEditor key={item.assessmentId}
          label={assessments.length > 1 ? `${item.industryName} · ${item.assessmentSubjectName}` : undefined}
          value={draft.assessments[item.assessmentId]} originalAmount={String(item.amountKrw)}
          onChange={value => changeAssessment(item.assessmentId, item.version, value)}
          action={onAssessmentsChanged && index === 0 && manageButton} />)}
        {data.capabilities && !assessments.length && pendingAddition && <div className="group flex items-center justify-between">
          <p role="status">실적 항목 추가·삭제에서 추가 결과를 다시 확인해 주세요.</p>{manageButton}
        </div>}
        {data.capabilities && !assessments.length && !pendingAddition && <AssessmentEditor
          value={draft.firstAssessment ?? { amountKrw: "", assessmentYear: null, representativeLicense: null }}
          action={<><span className="text-sm text-grayscale-600">{primary ? `${primary.name}에 등록` : "주력업종을 골라 주세요."}</span>{onAssessmentsChanged && manageButton}</>}
          onChange={value => setEdits({ ...edits, firstAssessment: value.amountKrw ? value : undefined })} />}
        {certifications.length > 0 && <EditorCard title="우리 회사에 해당하는 기업 유형이 있나요?">
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(certificationLabels).filter(([type]) => type in draft.certifications).map(([type, label]) =>
              <EditorChoice key={type} selected={draft.certifications[type] === true}
                onSelect={() => changeCertifications({ ...edits.certifications, [type]: !draft.certifications[type] })}>{label}</EditorChoice>)}
            <EditorChoice selected={none} onSelect={() => changeCertifications(Object.fromEntries(certifications.map(type => [type, false])))}>해당 없어요</EditorChoice>
          </div>
          <EditorHint>해당하는 걸 모두 골라 주세요. 없으면 &apos;해당없음&apos;을 눌러주세요.</EditorHint>
        </EditorCard>}
        <EditorCard title="희망하시는 입찰공고 금액대가 있나요?">
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(editorAmountRanges).map(([value, label]) => <EditorChoice key={value} small={!verified} selected={draft.preference === value}
              onSelect={() => setEdits({ ...edits, preference: value === original.preference ? undefined : value as PreferredBidNoticeAmountRange })}>{label}</EditorChoice>)}
          </div>
        </EditorCard>
      </fieldset>
      {/* 펼친 선택 목록(z-10, z-20)이 바에 가리지 않도록 더 낮은 순서를 쓴다. */}
      <footer className={`sticky bottom-0 z-[5] bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.04)] ${verified ? "mt-[14px]" : "mt-[38px]"}`}>
        {/* 어디서 저장을 눌러도 결과가 보이도록 안내도 고정된 바 안에 둔다. */}
        {(message || reloadAction) && <div className="mx-auto flex max-w-[800px] flex-wrap items-center gap-2 px-5 pt-4">
          {message && <p role="status" className="min-w-0 flex-1 basis-60 rounded-lg bg-primary-100 p-4 text-sm">{message}</p>}
          {reloadAction}
        </div>}
        <div className="mx-auto flex min-h-[110px] max-w-[800px] flex-wrap items-center justify-between gap-2 px-5 py-[23px]">
          <div className="flex items-center gap-6 max-sm:hidden">
            <Image src="/icon/figma/save-emoji.png" unoptimized loading="eager" width={64} height={64} alt="" />
            <p className="text-xl font-bold leading-7 text-[#343a40]">바꾼내용을 저장할까요?<br />저장하기를 눌러야 반영돼요.</p>
          </div>
          <div className="grid w-full max-w-[408px] grid-cols-2 gap-2 text-lg font-bold leading-[25px]">
            <button type="button" disabled={locked} className="h-16 rounded-2xl bg-grayscale-50 text-grayscale-600" onClick={() => setDialog("cancel")}>돌아가기</button>
            <button type="submit" disabled={disabled} className="h-16 rounded-2xl bg-primary-400 text-white disabled:opacity-40">{busy && onSave ? "저장 중…" : "저장하기"}</button>
          </div>
        </div>
      </footer>
    </form>
    {dialog === "cancel" && <ReferenceDialog variant="notice" title="변경사항을 취소할까요?" onClose={() => setDialog(null)}
      footer={<><button type="button" className="bg-grayscale-50 text-grayscale-600" onClick={() => setDialog(null)}>계속 수정</button><Link href={preview ? "/preview/my/company" : "/my/company"} className="flex items-center justify-center bg-primary-400 text-white">취소하기</Link></>}>
      저장하지 않은 변경사항은 사라져요.
    </ReferenceDialog>}
    {onAssessmentsChanged && <CompanyCapabilityManager data={data} onChanged={onAssessmentsChanged} onPendingAddition={setPendingAddition} editLocked={locked || !onSave} open={dialog === "manage"} onClose={() => setDialog(null)} />}
  </>;
}

export function BooleanChoice({ label, value, onChange }: { label: string; value: boolean | null; onChange: (value: boolean) => void }) {
  return <fieldset><legend className="mb-4 text-base font-bold leading-[22px]">{label}</legend><div className="grid grid-cols-2 gap-2">{[true, false].map(v => <button type="button" key={String(v)} aria-pressed={v === value} className={`h-12 rounded-xl border bg-white px-3 text-base font-semibold leading-[22px] ${value === v ? "border-primary-400 text-primary-400" : "border-grayscale-200"}`} onClick={() => onChange(v)}>{v ? "네, 있어요!" : "아니오, 없어요!"}</button>)}</div>{value === null ? <p className="mt-2 text-xs text-grayscale-500">아직 확인되지 않았어요</p> : null}</fieldset>;
}

type ProposalItem = ProfileProposal["items"][number];
type DecisionHandler = (proposal: ProfileProposal, ids: string[], decision: "ACCEPT" | "REJECT", fields: ReadonlyMap<string, CapabilityField>) => Promise<void>;
type Comparison = { label: string; before: string; after: string };
type UpdateRow = { subject?: string; comparisons: Comparison[]; field?: CapabilityField };

// 값이 빠진 것과 null은 둘 다 "모름"이라 같은 값으로 본다.
export function capabilityDifferences({ beforeValue, afterValue }: Pick<ProposalItem, "beforeValue" | "afterValue">) {
  return {
    amountChanged: String(beforeValue?.amountKrw ?? null) !== String(afterValue?.amountKrw ?? null),
    yearChanged: (beforeValue?.assessmentYear ?? null) !== (afterValue?.assessmentYear ?? null),
    licenseChanged: (beforeValue?.representativeLicense ?? null) !== (afterValue?.representativeLicense ?? null),
  };
}

function updateRows(item: ProposalItem, showSubject: boolean): UpdateRow[] {
  const { beforeValue: before, afterValue: after, target } = item;
  const name = target.assessmentSubjectName ?? target.industryName;
  if (item.fieldType === "PUBLIC_CERTIFICATION") {
    const certification = (value: ProfileProposalValue | null) => {
      if (!value) return "정보 없음";
      if (value.status === "NO") return target.type === "DISABLED_OWNED" ? "해당없어요" : "해당 없어요";
      return value.status === "YES" ? "해당" : "미확인";
    };
    return [{ comparisons: [{ label: certificationLabels[target.type ?? ""] ?? "회사 정보", before: certification(before), after: certification(after) }] }];
  }
  if (item.fieldType !== "CAPABILITY_AMOUNT") {
    return [{ comparisons: [{ label: name ?? "회사 정보", before: proposalValue(before), after: proposalValue(after) }] }];
  }
  // 업종이 하나이고 평가연도를 알면 시안처럼 업종 이름을 생략한다.
  const subject = name && (showSubject || !before || !after?.assessmentYear) ? name : undefined;
  const { amountChanged, yearChanged, licenseChanged } = capabilityDifferences(item);
  // 구버전 서버가 두 값을 한꺼번에 저장할 때는 선택도 하나만 제공한다.
  if (before && after && !yearChanged && item.canSelectCapabilityFields === true && amountChanged && licenseChanged) {
    const [amount, license] = capabilityComparisons(before, after);
    return [
      { subject, field: "AMOUNT_KRW", comparisons: [amount] },
      { subject, field: "REPRESENTATIVE_LICENSE", comparisons: [license] },
    ];
  }
  return [{ subject, comparisons: capabilityComparisons(before, after) }];
}

export function ProfileUpdates({ proposals, multipleAssessments = false, busy, onClose, onDecide, onComplete, initiallySelected = false }: {
  proposals: readonly ProfileProposal[]; multipleAssessments?: boolean; busy: boolean; onClose: () => void; onDecide?: DecisionHandler;
  onComplete?: (decision: "ACCEPT" | "REJECT") => void; initiallySelected?: boolean;
}) {
  const pending = proposals.flatMap(proposal => proposal.items.filter(item => item.status === "PENDING").map(item => ({ proposal, item })));
  const showSubject = multipleAssessments || pending.filter(({ item }) => item.fieldType === "CAPABILITY_AMOUNT").length > 1;
  const rows = pending.flatMap(({ proposal, item }) => updateRows(item, showSubject).map(row => ({
    ...row, proposal, item, key: JSON.stringify([proposal.proposalId, item.itemId, item.version, row.field]),
  })));
  const [selected, setSelected] = useState<string[]>(() => initiallySelected && rows.length ? [rows[0].key] : []);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const lock = useRef(false);
  // 같은 제안도 버전이 바뀌면 다시 선택한다. 다른 제안 사이에는 항목 번호가 겹칠 수 있다.
  const batches = proposals.map(proposal => {
    const selectedRows = rows.filter(row => row.proposal === proposal && selected.includes(row.key));
    const ids = new Set<string>();
    const fields = new Map<string, CapabilityField>();
    for (const { item, field } of selectedRows) {
      if (ids.has(item.itemId)) fields.delete(item.itemId);
      else if (field) fields.set(item.itemId, field);
      ids.add(item.itemId);
    }
    return { proposal, selectedRows, ids: [...ids], fields };
  }).filter(batch => batch.ids.length);
  const canReject = batches.length > 0 && batches.every(batch => batch.fields.size === 0);
  const disabled = busy || submitting;
  const close = () => { if (!disabled && !lock.current) onClose(); };
  async function decide(decision: "ACCEPT" | "REJECT") {
    if (disabled || lock.current || !onDecide || !batches.length || (decision === "REJECT" && !canReject)) return;
    lock.current = true; setSubmitting(true); setError("");
    try {
      for (const { proposal, selectedRows, ids, fields } of batches) {
        await onDecide(proposal, ids, decision, fields);
        // 뒤의 제안이 실패해도 이미 저장된 제안을 다시 보내지 않는다.
        setSelected(current => current.filter(key => !selectedRows.some(row => row.key === key)));
      }
      onComplete?.(decision);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error && /[가-힣]/.test(cause.message)
        ? cause.message : "변경사항을 적용하지 못했어요. 선택한 항목을 유지했으니 다시 시도해 주세요.");
    } finally { lock.current = false; setSubmitting(false); }
  }
  return <ReferenceDialog variant="form" backdropOpacity={0.4} title={"업데이트할\n항목을 선택해 주세요!"} onClose={close}
    panelClassName="rounded-[20px]! inset-ring inset-ring-grayscale-200 [&>button]:text-grayscale-700" titleClassName="text-grayscale-800!"
    footerGap={canReject ? 0 : 48}
    footer={<>
      <button type="button" disabled={disabled} className="bg-grayscale-50 text-grayscale-600" onClick={close}>닫기</button>
      <ActionButton aria-label="선택한 정보 업데이트" disabled={disabled || !onDecide || !batches.length} onClick={() => void decide("ACCEPT")}>{disabled ? "적용 중…" : "업데이트하기"}</ActionButton>
    </>}>
    <div className="h-[260px] space-y-2 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-xl bg-grayscale-50 p-4">
      {rows.map(({ subject, comparisons, key }) => <label key={key} className="flex min-h-14 cursor-pointer items-center gap-2 rounded-lg bg-white px-4 py-3 text-sm leading-[1.4] shadow-[0_0_12px_#f1f3f5]">
        <input type="checkbox" disabled={disabled} className="peer sr-only" checked={selected.includes(key)} onChange={e => {
          const checked = e.target.checked;
          setError("");
          setSelected(current => checked ? [...current, key] : current.filter(value => value !== key));
        }} />
        <span aria-hidden className="grid size-6 shrink-0 place-items-center peer-focus-visible:outline-2 peer-focus-visible:outline-primary-400"><span className={`grid size-5 place-items-center rounded-full text-white ${selected.includes(key) ? "bg-primary-400" : "bg-grayscale-100"}`}><CheckIcon className="size-3.5 stroke-current stroke-1" /></span></span>
        <span className="flex min-w-0 flex-1 flex-col gap-1 break-keep">
          {subject && <span className="text-xs font-medium text-grayscale-600">{subject}</span>}
          {comparisons.map(({ label, before, after }) => <span key={label} className="flex flex-wrap items-center justify-between gap-x-2">
            <strong className="text-grayscale-800">{label}</strong>
            <span className="ml-auto flex flex-wrap items-center justify-end gap-x-1 font-medium text-grayscale-700">
              <span>{before}</span><RightArrowIcon className="size-4 shrink-0" /><span className="font-bold text-primary-400">{after}</span>
            </span>
          </span>)}
        </span>
      </label>)}
      {!rows.length && <p className="py-8 text-center">회사 정보가 모두 최신이에요.</p>}
    </div>
    {canReject && <button type="button" disabled={disabled || !onDecide} className="h-12 text-sm text-grayscale-600 underline" onClick={() => void decide("REJECT")}>선택 정보 유지</button>}
    {error && <p role="alert" className="mt-4 text-danger">{error}</p>}
  </ReferenceDialog>;
}

function formatBusinessNumber(value: string): string {
  return /^\d{10}$/.test(value) ? `${value.slice(0, 3)}-${value.slice(3, 5)}-${value.slice(5)}` : value;
}

function proposalValue(value: ProfileProposalValue | null): string {
  if (!value) return "정보 없음";
  if (value.amountKrw !== undefined) return moneyLabel(value.amountKrw).replaceAll(" ", "");
  if (value.industryName) return value.industryName;
  if (value.present !== undefined) return value.present ? "등록" : "미등록";
  return value.status === "YES" ? "Y" : value.status === "NO" ? "N" : "미확인";
}

// 바뀐 값만 평가액, 평가연도, 대표면허 순서로 한 줄씩 보여 준다.
function capabilityComparisons(before: ProfileProposalValue | null, after: ProfileProposalValue | null): Comparison[] {
  const [oldAmount, newAmount] = [proposalValue(before), proposalValue(after)];
  // 억 단위 반올림으로 차이가 사라지는 경우 원 단위로 비교한다.
  const amount = (label: string, value: ProfileProposalValue | null) => {
    const krw = oldAmount === newAmount && value?.amountKrw !== undefined ? wholeKrw(value.amountKrw) : null;
    return krw === null ? label : `${krw.toLocaleString("ko-KR")}원`;
  };
  const known = <T,>(value: ProfileProposalValue | null, field: T | null | undefined, label: (field: T) => string) =>
    !value ? "정보 없음" : field == null ? "미확인" : label(field);
  const year = (value: ProfileProposalValue | null) => known(value, value?.assessmentYear, year => `${year}년`);
  const license = (value: ProfileProposalValue | null) => known(value, value?.representativeLicense, held => held ? "보유" : "미보유");
  const [oldYear, newYear] = [before?.assessmentYear ?? null, after?.assessmentYear ?? null];
  // 연도가 바뀌면 따로 한 줄로 알리고, 아니면 평가액 이름에 붙인다.
  const { amountChanged, licenseChanged, ...differences } = capabilityDifferences({ beforeValue: before, afterValue: after });
  const yearChanged = Boolean(before && after) && differences.yearChanged;
  const labelYear = yearChanged ? null : newYear ?? oldYear;
  const lines = [
    { label: `${labelYear ? `${String(labelYear).slice(-2)}년 ` : ""}시공능력평가액`, before: amount(oldAmount, before), after: amount(newAmount, after), changed: amountChanged },
    { label: "평가연도", before: year(before), after: year(after), changed: yearChanged },
    { label: "대표면허", before: license(before), after: license(after), changed: licenseChanged },
  ];
  const changed = lines.filter(line => line.changed);
  return (changed.length ? changed : lines.slice(0, 1)).map(({ label, before, after }) => ({ label, before, after }));
}
