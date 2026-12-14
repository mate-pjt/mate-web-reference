"use client";

import { formatCompanyDate } from "@/data/shared/company-date";
import { amountInputLabel, moneyLabel, wholeKrw } from "@/data/company-profile/money";
export { amountInputLabel, moneyLabel } from "@/data/company-profile/money";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { RightArrowIcon, CloseIcon, CheckIcon } from "@/components/icons";
import { useRef, useState } from "react";
import { useRouter } from "@/lib/fixture-aware-router";
import { CompanyProfileEditDialog } from "./company-profile-dialogs";
import { DigitAmountInput } from "@/components/ui/digit-amount-input";
import { Select } from "@/components/ui/select";
import { SearchInput } from "@/components/ui/input";
import { ActionButton, fieldClass } from "@/components/ui/reference-controls";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { FigmaPageHeading } from "@/components/ui/figma-page";
import { companyPrimaryIndustries } from "@/data/company-profile/primary-industries";
import { basicInformationDraft, openingDateLabel, type BasicInformationDraft } from "@/data/company-profile/basic-information";
import { CompanyBasicInformationEditor, type IndustrySearch } from "./company-basic-information-editor";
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
type AssessmentDraft = CapabilityWrite & { version: number };
type AssessmentEdit = { initial: AssessmentDraft; value: AssessmentDraft };

function sameAssessment(a: AssessmentDraft, b: AssessmentDraft) {
  // 서버는 금액의 맨 앞 0을 제거한다. 20자리 정수의 정밀도를 잃지 않게 문자열로 비교한다.
  return a.amountKrw.replace(/^0+(?=\d)/, "") === b.amountKrw.replace(/^0+(?=\d)/, "")
    && a.assessmentYear === b.assessmentYear && a.representativeLicense === b.representativeLicense;
}

export type ProfileDraft = {
  presentation?: ProfilePresentation;
  /** 주력업종·주소·개업일 편집값. 실제 서버 화면에서만 채우고 PUT /basic-information으로 저장한다. */
  basicInformation?: BasicInformationDraft;
  telephoneNumber: string;
  assessments: Record<string, AssessmentDraft>;
  certifications: Record<string, boolean | null>;
  preference: PreferredBidNoticeAmountRange | null;
};
export const amountRanges: Record<PreferredBidNoticeAmountRange, string> = {
  BELOW_100_MILLION: "1억 원 미만", FROM_100_MILLION_TO_500_MILLION: "1억 원 ~ 5억 원",
  FROM_500_MILLION_TO_1_BILLION: "5억 원 ~ 10억 원", FROM_1_BILLION_TO_5_BILLION: "10억 원 ~ 50억 원",
  AT_LEAST_5_BILLION: "50억 원 이상", ANY: "금액 무관",
};
const editorAmountRanges = { ...amountRanges, BELOW_100_MILLION: "~ 1억 원 미만", ANY: "상관없어요!" };
const certificationLabels: Record<string, string> = { WOMEN_OWNED: "여성기업", DISABLED_OWNED: "장애인기업", SOCIAL_ENTERPRISE: "사회적기업" };
export function profileDraft(data: ProfileScreenData, preview = false): ProfileDraft {
  return {
    telephoneNumber: preview ? "042-365-3371" : data.basic.telephoneNumber ?? "",
    assessments: Object.fromEntries(data.capabilities?.industries.flatMap(i => i.assessments.map(a => [a.assessmentId, { version: a.version, amountKrw: preview ? "120000000" : String(a.amountKrw), assessmentYear: a.assessmentYear, representativeLicense: a.representativeLicense }])) ?? []),
    certifications: Object.fromEntries(data.certifications?.items.map(c => [c.type, c.status === "UNKNOWN" ? null : c.status === "YES"]) ?? []),
    preference: data.preference,
  };
}
export function CompanyProfileScreen({ data, view = "dashboard", preview = false, busy = false, canEdit = true, canRefresh = true, canReview = true, message, onSave, onSearchIndustries, onRefresh, onDecide, banner, onEditRequest, onUploadPhoto, tallMetrics = false, presentationLabels = {}, editConfirmationOpen: controlledEditOpen, onEditConfirmationOpenChange, updatesOpen: controlledUpdatesOpen, onUpdatesOpenChange, onDecisionsComplete, dataStatuses }: {
  data: ProfileScreenData; view?: "dashboard" | "detail" | "edit"; preview?: boolean; busy?: boolean; tallMetrics?: boolean;
  presentationLabels?: { refreshBanner?: string; refresh?: string; preferredAmount?: string; certificationTitles?: Record<string, string> };
  canEdit?: boolean; canRefresh?: boolean; canReview?: boolean; message?: string;
  banner?: "refresh" | "verify"; onEditRequest?: () => void;
  /** 편집 화면에서 고른 프로필 사진을 서버에 올리고, 사진 옆에 보여 줄 결과 문장을 돌려준다. */
  onUploadPhoto?: (file: File) => Promise<string>;
  onSave?: (draft: ProfileDraft) => Promise<void>; onRefresh?: () => Promise<void>; onSearchIndustries?: IndustrySearch;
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
  if (view === "edit") return <ProfileEditor data={data} busy={busy} preview={preview} message={message} onSave={onSave} onSearchIndustries={onSearchIndustries} onUploadPhoto={onUploadPhoto} />;
  const openingDate = data.presentation
    ? `${data.presentation.year}.${data.presentation.month.padStart(2, "0")}`
    : basic.openingDate;
  return <div>
    {view === "dashboard" ? <div className="mb-8 [&_h1]:leading-[45px] [&_header>p]:leading-[25px]"><FigmaPageHeading title={<>{basic.companyName} 사장님!<br />메이트에 오신 것을 환영해요!</>} description="우리 회사에 딱! 맞는 공고와 실시간 알림을 받아보세요." /></div> : <h1 className="mb-6 text-lg font-bold leading-[25px] text-grayscale-900">회사 정보 관리</h1>}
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

/** onPhotoFile이 있으면 고른 파일을 서버 업로드로 넘기고, 없고 onPhoto만 있으면(미리보기) 화면 안에서만 바꾼다. */
function CompanyIdentity({ profile, photo, detail = false, onPhoto, onPhotoFile, photoBusy = false }: { profile: CompanyBasicProfileResponse; photo?: string | null; detail?: boolean; onPhoto?: (photo: string) => void; onPhotoFile?: (file: File) => void; photoBusy?: boolean }) {
  const verified = profile.verificationStatus === "VERIFIED";
  return <div className={`flex items-center ${detail ? "gap-6" : "gap-5"}`}><div className={`grid size-20 shrink-0 place-items-center rounded-full ${verified ? "bg-grayscale-50" : "bg-grayscale-300"}`}>{photo ? <div role="img" aria-label="회사 프로필" className="size-20 rounded-full bg-cover bg-center" style={{ backgroundImage: `url("${photo}")` }} /> : <Image unoptimized loading="eager" src={verified ? "/icon/24dp/ceo.svg" : "/icon/figma/company-unverified.png"} width={verified ? 60 : 80} height={verified ? 60 : 80} alt="회사 프로필" />}</div><div><div className={`flex gap-2 ${detail ? "items-center" : "flex-col items-start"}`}><h2 className="text-2xl font-bold leading-[34px] text-grayscale-900">{profile.companyName}</h2><span className={`rounded-md px-2 py-1 text-sm font-semibold leading-5 ${verified ? "bg-[#eeffeb] text-[#24c304]" : "bg-grayscale-50 text-grayscale-800"}`}>{verified ? "인증" : "인증필요"}</span></div>
    {detail && (onPhoto || onPhotoFile ? <div className="mt-2 flex items-center gap-2">
      <label className={`flex h-8 w-32 items-center justify-center rounded-md border border-grayscale-200 text-sm font-medium ${photoBusy ? "cursor-wait text-grayscale-500" : "cursor-pointer text-grayscale-800"}`}>{photoBusy ? "사진 올리는 중…" : "프로필 사진 업로드"}<input aria-label="회사 프로필 사진" type="file" accept="image/png,image/jpeg" className="sr-only" disabled={photoBusy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file && onPhotoFile) { onPhotoFile(file); return; } if (!file || !["image/png", "image/jpeg"].includes(file.type) || file.size > 5 * 1024 * 1024) return; const reader = new FileReader(); reader.onload = () => onPhoto?.(String(reader.result)); reader.readAsDataURL(file); }} /></label>
      <span className="text-sm font-medium text-grayscale-500">JPG, PNG 파일 (최대 5MB)</span>
    </div> : <p className="mt-2 text-sm font-medium leading-5 text-grayscale-600">최근 업데이트 {formatCompanyDate(profile.updatedAt).replaceAll("-", ".")}</p>)}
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
  return <div className={`${tall ? "min-h-[146px]" : "min-h-[126px]"} rounded-2xl bg-grayscale-50 p-6`}><div className="flex h-6 items-center gap-1 text-base font-medium leading-[22px] text-grayscale-800"><Image unoptimized loading="eager" src={icon.startsWith("figma/") ? `/icon/${icon}.png` : `/icon/24dp/${icon}.svg`} width={24} height={24} alt="" />{title}<CompanyDataStatusBadge status={status} className="ml-1" /></div><p className="mt-5 text-right text-2xl font-bold leading-[34px]">
    {range ? <span className="inline-flex items-center gap-1">
      <span className="inline-flex gap-0.5"><span>{range[1]}</span><span>억 원</span></span>
      {range[2] && <><span> ~ </span><span className="inline-flex gap-0.5"><span>{range[2]}</span><span>억 원</span></span></>}
    </span> : value}
  </p></div>;
}

function ProfileEditor({ data, preview, busy, message, onSave, onSearchIndustries, onUploadPhoto }: { data: ProfileScreenData; preview: boolean; busy: boolean; message?: string; onSave?: (draft: ProfileDraft) => Promise<void>; onSearchIndustries?: IndustrySearch; onUploadPhoto?: (file: File) => Promise<string> }) {
  const [basicInformation, setBasicInformation] = useState(() => basicInformationDraft(data.basic));
  const current = profileDraft(data, preview);
  const [draft, setDraft] = useState(() => ({ ...current, assessments: {} as Record<string, AssessmentEdit> }));
  const [photo, setPhoto] = useState<string | null>(data.presentation?.photo ?? null);
  const [photoMessage, setPhotoMessage] = useState(""), [photoBusy, setPhotoBusy] = useState(false);
  const [city, setCity] = useState(data.presentation?.address?.split(" ")[0] ?? "대전광역시"), [district, setDistrict] = useState(data.presentation?.address?.split(" ")[1] ?? "대덕구");
  const [year, setYear] = useState(data.presentation?.year ?? basicInformation.openingYear);
  const [month, setMonth] = useState(data.presentation?.month ?? basicInformation.openingMonth);
  const [industries, setIndustries] = useState(() => preview ? ["금속 · 창호 · 지붕 · 건축물 조립"] : data.presentation?.industries ?? companyPrimaryIndustries(data.basic).map(i => i.name));
  const [industry, setIndustry] = useState("");
  const [cancel, setCancel] = useState(false);
  const prefix = preview ? "/preview" : "";
  const selectClass = "w-full [&>button]:h-12 [&>button]:justify-between [&>button]:px-[9px] [&>button_svg]:text-grayscale-500 [&>button]:text-base [&>button]:font-medium [&>button]:text-grayscale-800";
  // 조회 실패 시에는 삭제 여부를 알 수 없다. 확인된 목록에서만 삭제·저장이 끝난 편집을 정리한다.
  const settled = data.capabilities === null ? [] : Object.keys(draft.assessments).filter(id => {
    const latest = current.assessments[id];
    return !latest || sameAssessment(draft.assessments[id].value, latest);
  });
  if (settled.length) {
    const assessments = { ...draft.assessments };
    for (const id of settled) delete assessments[id];
    setDraft({ ...draft, assessments });
  }
  // 편집을 시작한 값과 버전을 함께 보관한다. 원래 값으로 되돌리면 서버의 최신 값을 따른다.
  function editAssessment(id: string, value: AssessmentDraft) {
    const assessments = { ...draft.assessments };
    const latest = current.assessments[id];
    const initial = assessments[id]?.initial.version === value.version ? assessments[id].initial : latest;
    if (sameAssessment(value, initial) || sameAssessment(value, latest)) delete assessments[id];
    else assessments[id] = { initial, value };
    setDraft({ ...draft, assessments });
  }
  const assessmentEntries = Object.entries(current.assessments).map(([id, latest]) => [id, draft.assessments[id]?.value ?? latest] as const);
  return <form className="text-grayscale-800 [&_input]:text-base [&_input]:font-medium" onSubmit={async e => { e.preventDefault(); await onSave?.({ ...draft, assessments: Object.fromEntries(assessmentEntries), presentation: { photo, industries, address: `${city} ${district}`, year, month }, basicInformation: preview ? undefined : basicInformation }); }}>
    <h1 className="mb-6 text-lg font-bold leading-[25px] text-grayscale-900">회사 정보 관리</h1>
    {!preview && <p className="mb-5 rounded-lg bg-grayscale-50 p-4 text-sm text-grayscale-600">프로필 사진은 고르는 즉시 저장돼요. 주력업종·주소·개업일·전화번호·실적·인증·희망 금액은 저장하기를 눌러 저장해요.</p>}
    <CompanyIdentity profile={data.basic} photo={preview ? photo : data.basic.profilePhotoUrl ?? null} detail photoBusy={photoBusy}
      onPhoto={preview ? setPhoto : undefined}
      onPhotoFile={!preview && onUploadPhoto ? file => { setPhotoBusy(true); setPhotoMessage(""); void onUploadPhoto(file).then(setPhotoMessage).finally(() => setPhotoBusy(false)); } : undefined} />
    {photoMessage ? <p role="status" aria-label="프로필 사진 상태" className="mt-3 text-sm font-medium text-grayscale-700">{photoMessage}</p> : null}
    <div className="mt-6 space-y-4">
      <EditorField label="회사명"><input className={fieldClass} value={preview ? "파인엠이이에스" : data.basic.companyName.replace("(주)", "")} disabled /></EditorField>
      <EditorField label="사업자등록번호"><input className={fieldClass} value={formatBusinessNumber(data.basic.businessNumber)} disabled /></EditorField>
      <EditorField label="대표자명"><input className={fieldClass} value={data.basic.representativeName ?? ""} disabled /></EditorField>
      {!preview ? <CompanyBasicInformationEditor draft={basicInformation} onChange={setBasicInformation} onSearchIndustries={onSearchIndustries} /> : <><EditorField label="주력업종"><><SearchInput className="h-12 w-full bg-white [&>svg]:order-2 [&>svg]:ml-1 [&>svg]:mr-0 [&>svg]:size-5" placeholder="주력업종을 검색해주세요." value={industry} onValueChange={setIndustry} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (industry.trim()) { setIndustries([...new Set([...industries, industry.trim()])]); setIndustry(""); } } }} /><div className="mt-4 flex flex-wrap gap-2">{industries.map(i => <button type="button" key={i} className="inline-flex h-7 items-center gap-1 rounded-md bg-primary-100 px-2 text-sm font-medium text-primary-400" onClick={() => { setIndustries(industries.filter(v => v !== i)); }}>{i}<CloseIcon className="size-4" aria-label={`${i} 삭제`} /></button>)}</div></></EditorField>
      <EditorField label="주소"><div className="grid grid-cols-2 gap-2"><Select className={selectClass} boxClassName="w-full" value={city} options={["대전광역시", "서울특별시", "인천광역시", "경상남도"].map(label => ({ value: label, label }))} onValueChange={v => { setCity(v); }} /><Select className={selectClass} boxClassName="w-full" value={district} options={["대덕구", "중구", "서구", "유성구", "동구"].map(label => ({ value: label, label }))} onValueChange={v => { setDistrict(v); }} /></div></EditorField></>}
      <EditorField label="전화번호"><input type="tel" maxLength={30} className={fieldClass} value={draft.telephoneNumber} onChange={e => setDraft({ ...draft, telephoneNumber: e.target.value })} /></EditorField>
      {preview && <EditorField label="개업일"><div className="grid grid-cols-2 gap-2"><Select className={selectClass} boxClassName="w-full" value={year} options={Array.from({ length: 100 }, (_, i) => ({ value: String(2026 - i), label: `${2026 - i}년` }))} onValueChange={v => { setYear(v); }} /><Select ariaLabel="개업 월" className={selectClass} boxClassName="w-full" value={month} options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}월` }))} onValueChange={v => { setMonth(v); }} /></div></EditorField>}
    </div>
    <div data-profile-divider="basic" className="my-6 border-t border-grayscale-200" />
    {assessmentEntries.map(([id, assessment]) => <div key={id}><h2 className="mb-3 text-lg font-bold leading-[25px]">회사의 가장 최근 시공능력평가액은 얼마인가요?<span className="ml-1 text-base font-medium leading-[22px] text-primary-400" aria-hidden>*</span></h2><DigitAmountInput height={48} showLeadingSeparators maxLength={preview ? 15 : 20} value={assessment.amountKrw} onChange={amountKrw => editAssessment(id, { ...assessment, amountKrw })} /><p className="mt-1.5 text-right text-sm font-semibold leading-5 text-primary-400">{amountInputLabel(assessment.amountKrw, { compactMan: true })}</p></div>)}
    {!assessmentEntries.length && <p className="rounded-lg bg-grayscale-50 p-4 text-sm text-grayscale-600">등록된 평가 항목이 없어요. 최근 정보 업데이트에서 업종과 실적을 먼저 확인해 주세요.</p>}
    <div className="mt-5 space-y-8 rounded-lg bg-grayscale-50 p-6 [&_legend]:mb-3">{assessmentEntries.map(([id, assessment]) => <BooleanChoice key={id} label="회사를 대표하는 면허를 가지고 있나요?" value={assessment.representativeLicense} onChange={representativeLicense => editAssessment(id, { ...assessment, representativeLicense })} />)}{data.certifications?.items.map(c => <BooleanChoice key={c.type} label={`회사가 ${certificationLabels[c.type]}에 해당하시나요?`} value={draft.certifications[c.type] ?? null} onChange={v => setDraft({ ...draft, certifications: { ...draft.certifications, [c.type]: v } })} />)}</div>
    <div data-profile-divider="preferences" className="my-6 border-t border-grayscale-200" /><h2 className="mb-4 text-lg font-bold leading-[25px]">희망하시는 입찰공고 금액대가 있으신가요?</h2>
    <div className="grid grid-cols-2 gap-2">{Object.entries(editorAmountRanges).map(([value, label]) => <button key={value} type="button" aria-pressed={draft.preference === value} onClick={() => setDraft({ ...draft, preference: value as PreferredBidNoticeAmountRange })} className={`h-12 rounded-lg border text-base font-semibold ${draft.preference === value ? "border-primary-400 bg-primary-100 text-primary-400" : "border-grayscale-200"}`}>{label}</button>)}</div>
    {message ? <p role="status" className="mt-5 rounded-lg bg-primary-100 p-4 text-sm text-grayscale-700">{message}</p> : null}
    <div className="mt-[26px] grid grid-cols-2 gap-2"><ActionButton className="h-16 rounded-2xl! border-0 bg-grayscale-50! text-lg! font-bold! leading-[25px] text-grayscale-600!" tone="secondary" onClick={() => setCancel(true)}>돌아가기</ActionButton><ActionButton className="h-16 rounded-2xl! text-lg! font-bold! leading-[25px]" type="submit" disabled={busy || photoBusy || !onSave}>{busy ? "저장 중…" : "저장하기"}</ActionButton></div>
    {cancel && <ReferenceDialog variant="notice" title="변경사항을 취소할까요?" onClose={() => setCancel(false)} footer={<><button className="bg-grayscale-50 text-grayscale-600" onClick={() => setCancel(false)}>계속 수정</button><Link href={`${prefix}/my/company`} className="flex items-center justify-center bg-primary-400 text-white">취소하기</Link></>}>저장하지 않은 변경사항은 사라져요.</ReferenceDialog>}
  </form>;
}
function EditorField({ label, children }: { label: string; children: React.ReactNode }) { return <div><p className="mb-2 text-base font-medium leading-[22px]">{label}</p>{children}</div>; }

export function BooleanChoice({ label, value, onChange }: { label: string; value: boolean | null; onChange: (value: boolean) => void }) {
  return <fieldset><legend className="mb-4 text-base font-bold leading-[22px]">{label}</legend><div className="grid grid-cols-2 gap-2">{[true, false].map(v => <button type="button" key={String(v)} aria-pressed={v === value} className={`h-12 rounded-xl border bg-white px-3 text-base font-semibold leading-[22px] ${value === v ? "border-primary-400 text-primary-400" : "border-grayscale-200"}`} onClick={() => onChange(v)}>{v ? "네, 있어요!" : "아니오, 없어요!"}</button>)}</div>{value === null ? <p className="mt-2 text-xs text-grayscale-500">아직 확인되지 않았어요</p> : null}</fieldset>;
}

type ProposalItem = ProfileProposal["items"][number];
type DecisionHandler = (proposal: ProfileProposal, ids: string[], decision: "ACCEPT" | "REJECT", fields: ReadonlyMap<string, CapabilityField>) => Promise<void>;
type UpdateRow = {
  title: string;
  comparisons: { label: string; before: string; after: string }[];
  field?: CapabilityField;
};

export function capabilityDifferences({ beforeValue, afterValue }: ProposalItem) {
  return {
    amountChanged: String(beforeValue?.amountKrw) !== String(afterValue?.amountKrw),
    licenseChanged: beforeValue?.representativeLicense !== afterValue?.representativeLicense,
  };
}

function updateRows(item: ProposalItem, showSubject: boolean): UpdateRow[] {
  const { beforeValue: before, afterValue: after, target } = item;
  const subject = target.assessmentSubjectName ?? target.industryName;
  if (item.fieldType === "PUBLIC_CERTIFICATION") {
    const certification = (value: ProfileProposalValue | null) => {
      if (!value) return "정보 없음";
      if (value.status === "NO") return target.type === "DISABLED_OWNED" ? "해당없어요" : "해당 없어요";
      return value.status === "YES" ? "해당" : "미확인";
    };
    return [{ title: certificationLabels[target.type ?? ""] ?? "회사 정보", comparisons: [{ label: "", before: certification(before), after: certification(after) }] }];
  }
  if (item.fieldType === "CAPABILITY_AMOUNT" && before && after && before.assessmentYear === after.assessmentYear) {
    const { amountChanged, licenseChanged } = capabilityDifferences(item);
    const split = item.canSelectCapabilityFields === true && amountChanged && licenseChanged;
    // 구버전 서버가 두 값을 한꺼번에 저장할 때는 선택도 하나만 제공한다.
    if (split || amountChanged !== licenseChanged) {
      const rows: UpdateRow[] = [];
      const prefix = showSubject && subject ? `${subject} · ` : "";
      if (amountChanged) {
        const title = after.assessmentYear ? `${String(after.assessmentYear).slice(-2)}년 시공능력평가액` : "시공능력평가액";
        const [oldAmount, newAmount] = [proposalValue(before), proposalValue(after)];
        // 억 단위 반올림으로 차이가 사라지는 경우 원 단위로 비교한다.
        const amount = (label: string, value: ProfileProposalValue) => {
          if (oldAmount !== newAmount || value.amountKrw === undefined) return label;
          const krw = wholeKrw(value.amountKrw);
          return krw === null ? label : `${krw.toLocaleString("ko-KR")}원`;
        };
        rows.push({
          title: !after.assessmentYear && subject && !showSubject ? subject : prefix + title,
          field: split ? "AMOUNT_KRW" : undefined,
          comparisons: [{ label: "", before: amount(oldAmount, before), after: amount(newAmount, after) }],
        });
      }
      if (licenseChanged) {
        const license = (value: ProfileProposalValue) => value.representativeLicense == null ? "미확인" : value.representativeLicense ? "보유" : "미보유";
        rows.push({ title: prefix + "대표면허", field: split ? "REPRESENTATIVE_LICENSE" : undefined, comparisons: [{ label: "", before: license(before), after: license(after) }] });
      }
      return rows;
    }
  }
  return [{ title: subject ?? "회사 정보", comparisons: proposalComparisons(before, after) }];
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
      {rows.map(({ title, comparisons, key }) => <label key={key} className="flex min-h-14 cursor-pointer items-center gap-2 rounded-lg bg-white px-4 py-3 text-sm leading-5 text-grayscale-800 shadow-[0_0_24px_#f1f3f5]">
        <input type="checkbox" disabled={disabled} className="peer sr-only" checked={selected.includes(key)} onChange={e => {
          const checked = e.target.checked;
          setError("");
          setSelected(current => checked ? [...current, key] : current.filter(value => value !== key));
        }} />
        <span aria-hidden className="grid size-6 shrink-0 place-items-center peer-focus-visible:outline-2 peer-focus-visible:outline-primary-400"><span className={`grid size-5 place-items-center rounded-full text-white ${selected.includes(key) ? "bg-primary-400" : "bg-grayscale-100"}`}><CheckIcon className="size-3.5 stroke-current stroke-1" /></span></span>
        <strong className="min-w-0">{title}</strong>
        <span className="ml-auto flex min-w-0 flex-col gap-1 font-medium text-grayscale-700">
          {comparisons.map(comparison => <span key={comparison.label} className="flex flex-wrap items-center gap-1">
            <span>{comparison.label ? `${comparison.label} ` : ""}{comparison.before}</span><RightArrowIcon className="size-4 shrink-0" /><span className="font-bold text-primary-400">{comparison.after}</span>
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

function proposalComparisons(before: ProfileProposalValue | null, after: ProfileProposalValue | null) {
  const fields = (["amountKrw", "assessmentYear", "representativeLicense"] as const)
    .filter(field => before?.[field] !== undefined || after?.[field] !== undefined);
  if (!fields.length) return [{ label: "", before: proposalValue(before), after: proposalValue(after) }];
  const labels = { amountKrw: "평가액", assessmentYear: "평가연도", representativeLicense: "대표면허" };
  function valueFor(value: ProfileProposalValue | null, field: typeof fields[number]) {
    if (!value) return "정보 없음";
    if (value[field] === undefined || value[field] === null) return "미확인";
    if (field === "amountKrw") return moneyLabel(value.amountKrw!).replaceAll(" ", "");
    if (field === "assessmentYear") return `${value.assessmentYear}년`;
    return value.representativeLicense ? "해당" : "미해당";
  }
  return fields.map(field => ({ label: labels[field], before: valueFor(before, field), after: valueFor(after, field) }));
}
