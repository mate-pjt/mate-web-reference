"use client";
import Link from "@/components/ui/fixture-link";
import { RightArrowIcon } from "@/components/icons";
import { CompanyProfileEditDialog, CompanyProfilePartialDialog, CompanyProfileRefreshLoading } from "@/features/company-profile/company-profile-dialogs";
import { FigmaToast } from "@/components/ui/figma-page";
import { readReferenceAlerts } from "@/data/reference-preview/reader";
import { findFigmaFrame } from "@/data/reference-preview/figma-coverage";
import { useState } from "react";
import { MyPageShell } from "@/components/my-page-shell";
import { CompanyEditorPage } from "@/features/company-profile/company-editor-page";
import { previewUpdateAssessment, readReferenceProfile, readReferenceProfileUpdates } from "@/data/reference-preview/reader";
import { capabilityDifferences, CompanyProfileScreen, ProfileUpdates, type ProfileDraft, type ProfileScreenData } from "@/features/company-profile/company-profile-screen";
import { BidAlertBoardView } from "@/features/bid-alerts/bid-alert-board";
import type { AlertCategory } from "@/data/bid-alerts/client";
import { useReferencePreview } from "./preview-provider";
export function PreviewProfile({ view: requestedView = "dashboard", frameId }: { view?: "dashboard" | "detail" | "edit"; frameId?: string }) {
  const preview = useReferencePreview();
  const updateFrame = ["3135:71126", "3135:71288"].includes(frameId ?? "");
  const [example, setExample] = useState(() => readReferenceProfile(true));
  const { profile, setProfile } = updateFrame ? { profile: example, setProfile: setExample } : preview;
  const name = frameId ? findFigmaFrame(frameId)?.name ?? "" : "";
  const [view, setView] = useState(frameId ? ["3135:69602", "3135:75183"].includes(frameId) ? "edit" : name.startsWith("4.0.") ? "dashboard" : "detail" : requestedView);
  const unverified = name.startsWith("4.3.") || name.startsWith("4.4.") || name.includes("첨부하지않은");
  const banner = name.includes("해가바뀐경우") ? "refresh" : name.includes("첨부하지않은") ? "verify" : undefined;
  const loading = ["3135:68996", "3135:72113"].includes(frameId ?? "");
  const [dialog, setDialog] = useState<"edit" | "updates" | "partial" | "loading" | null>(loading ? "loading" : ["3135:69008", "3135:72134"].includes(frameId ?? "") ? "edit" : updateFrame ? "updates" : frameId === "3135:72125" ? "partial" : null);
  const [updates, setUpdates] = useState(() => updateFrame ? example.proposals : readReferenceProfileUpdates(profile));
  const [message, setMessage] = useState(["3135:69434", "3135:72982"].includes(frameId ?? "") ? "이미 최신 정보로 유지되고 있어요!" : ["3135:70479", "3135:72660"].includes(frameId ?? "") ? "정보가 새롭게 업데이트되었어요!" : frameId === "3135:70640" ? "프로필 사진을 변경했어요!" : "");
  const data = { ...profile, proposals: [], basic: { ...profile.basic, verificationStatus: unverified ? "UNVERIFIED" : profile.basic.verificationStatus } };
  async function save(draft: ProfileDraft) {
    const info = draft.basicInformation;
    setProfile(current => ({ ...current, presentation: draft.presentation, basic: {
      ...current.basic, telephoneNumber: draft.telephoneNumber,
      primaryIndustry: info?.industries.find(i => i.code === info.primaryIndustryCode) ?? null,
      primaryIndustries: info?.industries,
      address: info ? { zipCode: info.zipCode, baseAddress: info.baseAddress, detailAddress: info.detailAddress } : current.basic.address,
    }, preference: draft.preference,
      capabilities: current.capabilities ? { ...current.capabilities, industries: current.capabilities.industries.map(i => ({ ...i, assessments: i.assessments.map(a => ({ ...a, ...draft.assessments[a.assessmentId] })) })) } : null,
      certifications: current.certifications ? { items: current.certifications.items.map(c => ({ ...c, status: draft.certifications[c.type] === true ? "YES" : draft.certifications[c.type] === false ? "NO" : "UNKNOWN" })) } : null,
    })); setMessage("정보가 새롭게 업데이트되었어요!"); setView("detail");
  }
  const screen = view === "edit" ? <CompanyEditorPage preview>
    <CompanyProfileScreen data={editorExample(data, frameId)} view="edit" preview onSave={save}
      onSearchIndustries={async keyword => industryExamples.filter(item => item.name.includes(keyword))} />
  </CompanyEditorPage> : <CompanyProfileScreen presentationLabels={{
    refreshBanner: frameId === "3135:68266" ? "해가 바뀌어 새로워진 우리 회사 정보를 가장 최신 정보로 업데이트해보세요!" : undefined,
    refresh: ["3135:72134", "3135:72660", "3135:72982"].includes(frameId ?? "") ? "최신정보 불러오기" : undefined, preferredAmount: frameId === "3135:72134" ? "희망입찰공고금액" : undefined, certificationTitles: frameId === "3134:65013" ? { WOMEN_OWNED: "여성기업 인증" } : undefined }} tallMetrics={["3135:71953", "3135:72134"].includes(frameId ?? "")} data={data} view={view as "dashboard" | "detail" | "edit"} banner={view === "dashboard" ? banner : undefined} preview onSave={save} onEditRequest={() => setDialog("edit")} onRefresh={async () => { setDialog("loading"); window.setTimeout(() => setDialog(unverified ? "partial" : "updates"), 1200); }} />;
  return <div data-figma-screen={frameId}>
    {view === "edit" ? screen : dialog === "loading" || dialog === "partial" ? <div className="min-h-[calc(100dvh-56px)] bg-grayscale-50" /> : view === "dashboard" ? <MyPageShell current="company" preview>{screen}</MyPageShell> : <div className={`min-h-[calc(100dvh-56px)] bg-grayscale-50 px-5 pb-16 ${frameId === "3135:71288" ? "pt-[29px]" : "pt-[30px]"}`}><div className="mx-auto max-w-[1100px]"><p className="mb-4 flex h-[22px] items-center gap-1 text-base font-medium text-grayscale-600"><Link href="/preview/my">마이페이지</Link><RightArrowIcon className="size-4" /><span className="font-bold text-grayscale-700">회사 정보 관리</span></p><div className="rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]">{screen}</div></div></div>}
    {dialog === "loading" && <CompanyProfileRefreshLoading unverified={unverified} />}
    {dialog === "edit" && <CompanyProfileEditDialog onClose={() => setDialog(null)} onConfirm={() => { setDialog(null); setView("edit"); }} />}
    {dialog === "partial" && <CompanyProfilePartialDialog onClose={() => setDialog(null)} onConfirm={() => { setDialog(null); setView("edit"); }} />}
    {dialog === "updates" && <ProfileUpdates proposals={updates} busy={false} onClose={() => setDialog(null)}
      multipleAssessments={(profile.capabilities?.industries.flatMap(group => group.assessments).length ?? 0) > 1}
      initiallySelected={frameId === "3135:71288" && updates[0].version === 1}
      onDecide={async (proposal, ids, decision, fields) => {
        const selected = proposal.items.filter(item => ids.includes(item.itemId));
        const capability = selected.find(item => item.fieldType === "CAPABILITY_AMOUNT");
        const field = capability && fields.get(capability.itemId);
        const differences = capability && capabilityDifferences(capability);
        const changes = {
          ...(!field && capability?.afterValue?.assessmentYear !== undefined
            ? { assessmentYear: capability.afterValue.assessmentYear } : {}),
          ...(differences?.amountChanged && field !== "REPRESENTATIVE_LICENSE" && capability?.afterValue?.amountKrw !== undefined
            ? { amountKrw: capability.afterValue.amountKrw } : {}),
          ...(differences?.licenseChanged && field !== "AMOUNT_KRW" && capability?.afterValue?.representativeLicense !== undefined
            ? { representativeLicense: capability.afterValue.representativeLicense } : {}),
        };
        if (decision === "ACCEPT") setProfile(current => {
          const target = capability && previewUpdateAssessment(current.capabilities);
          return {
            ...current,
            capabilities: target && current.capabilities ? { ...current.capabilities, industries: current.capabilities.industries.map(i => ({
              ...i, assessments: i.assessments.map(a => a === target ? { ...a, ...changes } : a),
            })) } : current.capabilities,
            certifications: current.certifications ? { items: current.certifications.items.map(c => {
              const status = selected.find(item => item.fieldType === "PUBLIC_CERTIFICATION" && item.target.type === c.type)?.afterValue?.status;
              return status === "YES" || status === "NO" ? { ...c, status } : c;
            }) } : null,
          };
        });
        setUpdates([{ ...proposal, version: proposal.version + 1, items: proposal.items.map(item => {
          if (!ids.includes(item.itemId)) return item;
          if (fields.has(item.itemId)) return { ...item, version: item.version + 1, canSelectCapabilityFields: false, beforeValue: { ...item.beforeValue, ...changes } };
          return { ...item, status: decision === "ACCEPT" ? "ACCEPTED" : "REJECTED" };
        }) }]);
        setMessage(decision === "ACCEPT" ? "정보가 새롭게 업데이트되었어요!" : "선택한 회사 정보를 유지했어요.");
      }} />}
    {message && <FigmaToast icon={message.startsWith("이미") ? "exclamation" : "check_circle"}>{message}</FigmaToast>}
  </div>;
}
const industryExamples = ["금속창호∙지붕∙건축물조립공사업", "실내건축공사업", "철근콘크리트공사업", "토공사업", "정보통신공사업"]
  .map((name, index) => ({ code: `preview-${index}`, name }));

/** 편집 시안에 직접 들어온 경우에만 시안의 예시값으로 시작한다. 저장 이후엔 편집값을 그대로 사용한다. */
function editorExample(data: ProfileScreenData, frameId?: string): ProfileScreenData {
  if (data.basic.primaryIndustries || (frameId !== "3135:69602" && frameId !== "3135:75183")) return data;
  return {
    ...data,
    basic: { ...data.basic, updatedAt: "2026-11-25T00:00:00+09:00", telephoneNumber: "042-365-3371",
      primaryIndustry: industryExamples[0], primaryIndustries: industryExamples.slice(0, 3) },
    capabilities: data.capabilities && { ...data.capabilities, industries: data.capabilities.industries.map(i => ({
      ...i, assessments: i.assessments.map(a => ({ ...a, amountKrw: "120000000", representativeLicense: true })),
    })) },
  };
}

export function PreviewAlerts({ frameId }: { frameId?: string }) {
  const shared = useReferencePreview();
  // 시안별 예시와 일반 미리보기의 관심 공고는 서로 바꾸지 않는다.
  const [frameAlerts, setFrameAlerts] = useState(() => {
    if (frameId === "2293:26421") return [];
    return readReferenceAlerts(frameId === "2293:24928" || frameId === "2293:25410" ? 9 : 6);
  });
  const alerts = frameId ? frameAlerts : shared.alerts;
  const setAlerts = frameId ? setFrameAlerts : shared.setAlerts;
  const [category, setCategory] = useState<AlertCategory | "ALL">("ALL");
  const count = (key: AlertCategory) => alerts.filter(i => i.category === key).length;
  return <MyPageShell current="alerts" preview><BidAlertBoardView key={frameId} frameId={frameId} preview items={alerts} category={category} onCategory={setCategory} onRelease={async target => setAlerts(items => target.scope === "ALL" ? [] : items.filter(i => !target.bidNoticeIds.includes(i.bidNoticeId)))} counts={{ total: alerts.length, general: count("GENERAL"), corrected: count("CORRECTED"), closed: count("CLOSED"), resultCompleted: count("RESULT_COMPLETED"), cancelled: count("CANCELLED") }} details={Object.fromEntries(alerts.map(i => [i.bidNoticeId, { agency: "경상남도 함양군", contract: "제한경쟁", amount: "28,250,000원" }]))} /></MyPageShell>;
}
