"use client";
import Link from "@/components/ui/fixture-link";
import { CheckIcon, RightArrowIcon } from "@/components/icons";
import { CompanyProfileEditDialog, CompanyProfileRefreshLoading } from "@/features/company-profile/company-profile-dialogs";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { ActionButton } from "@/components/ui/reference-controls";
import { FigmaToast } from "@/components/ui/figma-page";
import { findFigmaFrame } from "@/data/reference-preview/figma-coverage";
import { useState } from "react";
import { MyPageShell } from "@/components/my-page-shell";
import { CompanyEditorPage } from "@/features/company-profile/company-editor-page";
import { CompanyProfileScreen, type ProfileDraft, type ProfileScreenData } from "@/features/company-profile/company-profile-screen";
import { BidAlertBoardView } from "@/features/bid-alerts/bid-alert-board";
import type { AlertCategory } from "@/data/bid-alerts/client";
import { useReferencePreview } from "./preview-provider";
export function PreviewProfile({ view: requestedView = "dashboard", frameId }: { view?: "dashboard" | "detail" | "edit"; frameId?: string }) {
  const { profile, setProfile } = useReferencePreview();
  const name = frameId ? findFigmaFrame(frameId)?.name ?? "" : "";
  const [view, setView] = useState(frameId ? ["3135:69602", "3135:75183"].includes(frameId) ? "edit" : name.startsWith("4.0.") ? "dashboard" : "detail" : requestedView);
  const unverified = name.startsWith("4.3.") || name.startsWith("4.4.") || name.includes("첨부하지않은");
  const banner = name.includes("해가바뀐경우") ? "refresh" : name.includes("첨부하지않은") ? "verify" : undefined;
  const loading = ["3135:68996", "3135:72113"].includes(frameId ?? "");
  const [dialog, setDialog] = useState<"edit" | "updates" | "partial" | "loading" | null>(loading ? "loading" : ["3135:69008", "3135:72134"].includes(frameId ?? "") ? "edit" : ["3135:71126", "3135:71288"].includes(frameId ?? "") ? "updates" : frameId === "3135:72125" ? "partial" : null);
  const [selectedUpdates, setSelectedUpdates] = useState<number[]>(frameId === "3135:71288" ? [0] : []);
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
  </CompanyEditorPage> : <CompanyProfileScreen presentationLabels={{ refresh: ["3135:72134", "3135:72660", "3135:72982"].includes(frameId ?? "") ? "최신정보 불러오기" : undefined, preferredAmount: frameId === "3135:72134" ? "희망입찰공고금액" : undefined, spacedCertifications: frameId === "3135:71953", certificationTitles: frameId === "3135:72134" ? { WOMEN_OWNED: "여성기업인증여부", DISABLED_OWNED: "장애인기업인증여부", SOCIAL_ENTERPRISE: "사회적기업 인증 여부" } : undefined }} tallMetrics={["3135:71953", "3135:72134"].includes(frameId ?? "")} data={data} view={view as "dashboard" | "detail" | "edit"} banner={view === "dashboard" ? banner : undefined} preview onSave={save} onEditRequest={() => setDialog("edit")} onPhoto={photo => { setProfile(current => ({ ...current, presentation: { ...(current.presentation ?? { address: "", industries: [], year: "", month: "" }), photo } })); setMessage("프로필 사진을 변경했어요!"); }} onRefresh={async () => { setDialog("loading"); window.setTimeout(() => setDialog(unverified ? "partial" : "updates"), 1200); }} onDecide={async (proposal, selected, decision) => {
    setProfile(current => ({ ...current,
      capabilities: decision === "ACCEPT" && current.capabilities ? { ...current.capabilities, industries: current.capabilities.industries.map(i => ({ ...i, assessments: i.assessments.map(a => ({ ...a, amountKrw: proposal.items.find(item => selected.includes(item.itemId))?.afterValue?.amountKrw ?? a.amountKrw })) })) } : current.capabilities,
      proposals: current.proposals.map(p => p.proposalId === proposal.proposalId ? { ...p, items: p.items.map(i => selected.includes(i.itemId) ? { ...i, status: decision === "ACCEPT" ? "ACCEPTED" : "REJECTED" } : i) } : p),
    })); setMessage("선택한 정보를 미리보기에 반영했어요.");
  }} />;
  return <div data-figma-screen={frameId}>
    {view === "edit" ? screen : dialog === "loading" || (dialog === "partial" && frameId === "3135:72125") ? <div className="min-h-[calc(100dvh-56px)] bg-grayscale-50" /> : view === "dashboard" ? <MyPageShell current="company" preview>{screen}</MyPageShell> : <div className={`min-h-[calc(100dvh-56px)] bg-grayscale-50 px-5 pb-16 ${frameId === "3135:71288" ? "pt-[29px]" : "pt-[30px]"}`}><div className="mx-auto max-w-[1100px]"><p className="mb-4 flex h-[22px] items-center gap-1 text-base font-medium text-grayscale-600"><Link href="/preview/my">마이페이지</Link><RightArrowIcon className="size-4" /><span className="font-bold text-grayscale-800">회사 정보 관리</span></p><div className="rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]">{screen}</div></div></div>}
    {dialog === "loading" && <CompanyProfileRefreshLoading unverified={frameId === "3135:72113"} />}
    {dialog === "edit" && <CompanyProfileEditDialog unverified={frameId === "3135:72134"} onClose={() => setDialog(null)} onConfirm={() => { setDialog(null); setView("edit"); }} />}
    {dialog === "partial" && <ReferenceDialog variant="notice" icon="company" title="회사 정보만 먼저 불러왔어요!" onClose={() => setDialog(null)} footer={<><button className="bg-grayscale-50 text-grayscale-600" onClick={() => setDialog(null)}>다음에 하기</button><ActionButton onClick={() => { setDialog(null); setView("edit"); }}>직접 입력하기</ActionButton></>}>회사정보는 잘 가져왔지만 실적은 불러올 수 없었어요.<br />[직접 편집] 버튼을 누르면 사장님이 실적을 수정하고<br />바꿀 수 있어요.</ReferenceDialog>}
    {dialog === "updates" && <ReferenceDialog variant="form" backdropOpacity={0.4} title={"업데이트할\n항목을 선택해주세요!"} onClose={() => setDialog(null)} footer={<><button className="bg-grayscale-50 text-grayscale-600" onClick={() => setDialog(null)}>닫기</button><ActionButton disabled={!selectedUpdates.length} onClick={() => { setDialog(null); setMessage("정보가 새롭게 업데이트되었어요!"); setProfile(current => ({ ...current, capabilities: current.capabilities ? { ...current.capabilities, industries: current.capabilities.industries.map(i => ({ ...i, assessments: i.assessments.map(a => ({ ...a, amountKrw: selectedUpdates.includes(0) ? 3890000000 : a.amountKrw, representativeLicense: selectedUpdates.includes(1) ? true : a.representativeLicense })) })) } : null, certifications: current.certifications ? { items: current.certifications.items.map(c => ({ ...c, status: (c.type === "WOMEN_OWNED" && selectedUpdates.includes(2)) || (c.type === "DISABLED_OWNED" && selectedUpdates.includes(3)) ? "YES" : c.status })) } : null })); }}>업데이트하기</ActionButton></>}><div className="h-[260px] space-y-2 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-xl bg-grayscale-50 p-4">{["25년 시공능력평가액", "대표면허 여부", "여성기업 인증여부", "장애인기업 인증여부"].map((label, i) => <button className="flex h-14 w-full items-center gap-2 rounded-lg bg-white px-4 text-sm font-bold text-grayscale-900" key={label} role="checkbox" aria-checked={selectedUpdates.includes(i)} onClick={() => setSelectedUpdates(selectedUpdates.includes(i) ? selectedUpdates.filter(v => v !== i) : [...selectedUpdates, i])}><span className="grid size-6 shrink-0 place-items-center"><span className={`grid size-5 place-items-center rounded-full ${selectedUpdates.includes(i) ? "bg-primary-400 text-white" : "bg-grayscale-100 text-grayscale-300"}`}><CheckIcon className="size-3.5" /></span></span>{label}<span className="ml-auto flex items-center gap-1 font-medium text-grayscale-800"><span>{i === 0 ? "34.7억원" : "N"}</span><RightArrowIcon className="size-4" /><span className="font-bold text-primary-400">{i === 0 ? "38.9억원" : "Y"}</span></span></button>)}</div></ReferenceDialog>}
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
  const { alerts, setAlerts } = useReferencePreview();
  const [category, setCategory] = useState<AlertCategory | "ALL">("ALL");
  const count = (key: AlertCategory) => alerts.filter(i => i.category === key).length;
  return <MyPageShell current="alerts" preview><BidAlertBoardView key={frameId} frameId={frameId} preview items={frameId === "2293:26421" ? [] : alerts} category={category} onCategory={setCategory} onRelease={async target => setAlerts(items => target.scope === "ALL" ? [] : items.filter(i => !target.bidNoticeIds.includes(i.bidNoticeId)))} counts={{ total: ["2293:24928", "2293:25410"].includes(frameId ?? "") ? 9 : alerts.length, general: ["2293:24928", "2293:25410"].includes(frameId ?? "") ? 9 : count("GENERAL"), corrected: count("CORRECTED"), closed: count("CLOSED"), resultCompleted: count("RESULT_COMPLETED") }} details={Object.fromEntries(alerts.map(i => [i.bidNoticeId, { agency: "경상남도 함양군", contract: "제한경쟁", amount: "28,250,000원" }]))} /></MyPageShell>;
}
