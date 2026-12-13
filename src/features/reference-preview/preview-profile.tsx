"use client";
import Link from "@/components/ui/fixture-link";
import { RightArrowIcon } from "@/components/icons";
import { CompanyProfileEditDialog, CompanyProfileRefreshLoading } from "@/features/company-profile/company-profile-dialogs";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { ActionButton } from "@/components/ui/reference-controls";
import { FigmaToast } from "@/components/ui/figma-page";
import { findFigmaFrame } from "@/data/reference-preview/figma-coverage";
import { useState } from "react";
import { MyPageShell } from "@/components/my-page-shell";
import { readReferenceProfile, readReferenceProfileUpdates } from "@/data/reference-preview/reader";
import { capabilityDifferences, CompanyProfileScreen, ProfileUpdates, type ProfileDraft } from "@/features/company-profile/company-profile-screen";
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
  const [updates, setUpdates] = useState(() => updateFrame ? example.proposals : readReferenceProfileUpdates(profile.certifications));
  const [message, setMessage] = useState(["3135:69434", "3135:72982"].includes(frameId ?? "") ? "이미 최신 정보로 유지되고 있어요!" : ["3135:70479", "3135:72660"].includes(frameId ?? "") ? "정보가 새롭게 업데이트되었어요!" : frameId === "3135:70640" ? "프로필 사진을 변경했어요!" : "");
  const data = { ...profile, proposals: [], basic: { ...profile.basic, verificationStatus: unverified ? "UNVERIFIED" : profile.basic.verificationStatus } };
  async function save(draft: ProfileDraft) {
    setProfile(current => ({ ...current, presentation: draft.presentation, basic: { ...current.basic, telephoneNumber: draft.telephoneNumber }, preference: draft.preference,
      capabilities: current.capabilities ? { ...current.capabilities, industries: current.capabilities.industries.map(i => ({ ...i, assessments: i.assessments.map(a => ({ ...a, ...draft.assessments[a.assessmentId] })) })) } : null,
      certifications: current.certifications ? { items: current.certifications.items.map(c => ({ ...c, status: draft.certifications[c.type] === true ? "YES" : draft.certifications[c.type] === false ? "NO" : "UNKNOWN" })) } : null,
    })); setMessage("정보가 새롭게 업데이트되었어요!"); setView("detail");
  }
  const screen = <CompanyProfileScreen presentationLabels={{ refresh: ["3135:72134", "3135:72660", "3135:72982"].includes(frameId ?? "") ? "최신정보 불러오기" : undefined, preferredAmount: frameId === "3135:72134" ? "희망입찰공고금액" : undefined, spacedCertifications: frameId === "3135:71953", certificationTitles: frameId === "3135:72134" ? { WOMEN_OWNED: "여성기업인증여부", DISABLED_OWNED: "장애인기업인증여부", SOCIAL_ENTERPRISE: "사회적기업 인증 여부" } : undefined }} tallMetrics={["3135:71953", "3135:72134"].includes(frameId ?? "")} data={data} view={view as "dashboard" | "detail" | "edit"} banner={view === "dashboard" ? banner : undefined} preview onSave={save} onEditRequest={() => setDialog("edit")} onPhoto={photo => { setProfile(current => ({ ...current, presentation: { ...(current.presentation ?? { address: "", industries: [], year: "", month: "" }), photo } })); setMessage("프로필 사진을 변경했어요!"); }} onRefresh={async () => { setDialog("loading"); window.setTimeout(() => setDialog(unverified ? "partial" : "updates"), 1200); }} />;
  return <div data-figma-screen={frameId} className={frameId === "3135:69602" ? "[&_[data-profile-divider]]:w-[1135px]" : frameId === "3135:75183" ? "[&_[data-profile-divider=basic]]:w-[1122px]" : undefined}>
    {dialog === "loading" || (dialog === "partial" && frameId === "3135:72125") ? <div className="min-h-[calc(100dvh-56px)] bg-grayscale-50" /> : view === "dashboard" ? <MyPageShell current="company" preview>{screen}</MyPageShell> : <div className={`min-h-[calc(100dvh-56px)] bg-grayscale-50 px-5 pb-16 ${frameId === "3135:71288" ? "pt-[29px]" : "pt-[30px]"}`}><div className={`mx-auto ${frameId === "3135:75183" ? "max-w-[1183px] translate-x-[0.5px]" : "max-w-[1100px]"}`}><p className="mb-4 flex h-[22px] items-center gap-1 text-base font-medium text-grayscale-600"><Link href="/preview/my">마이페이지</Link><RightArrowIcon className="size-4" /><span className={frameId === "3135:75183" ? "font-medium text-grayscale-600" : "font-bold text-grayscale-800"}>회사 정보 관리</span>{frameId === "3135:75183" && <><RightArrowIcon className="size-4" /><span className="font-bold text-grayscale-800">직접 편집</span></>}</p><div className="rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]">{screen}</div></div></div>}
    {dialog === "loading" && <CompanyProfileRefreshLoading unverified={frameId === "3135:72113"} />}
    {dialog === "edit" && <CompanyProfileEditDialog unverified={frameId === "3135:72134"} onClose={() => setDialog(null)} onConfirm={() => { setDialog(null); setView("edit"); }} />}
    {dialog === "partial" && <ReferenceDialog variant="notice" icon="company" title="회사 정보만 먼저 불러왔어요!" onClose={() => setDialog(null)} footer={<><button className="bg-grayscale-50 text-grayscale-600" onClick={() => setDialog(null)}>다음에 하기</button><ActionButton onClick={() => { setDialog(null); setView("edit"); }}>직접 입력하기</ActionButton></>}>회사정보는 잘 가져왔지만 실적은 불러올 수 없었어요.<br />[직접 편집] 버튼을 누르면 사장님이 실적을 수정하고<br />바꿀 수 있어요.</ReferenceDialog>}
    {dialog === "updates" && <ProfileUpdates proposals={updates} busy={false} onClose={() => setDialog(null)}
      initiallySelected={frameId === "3135:71288" && updates[0].version === 1}
      onDecide={async (proposal, ids, decision, fields) => {
        const selected = proposal.items.filter(item => ids.includes(item.itemId));
        const capability = selected.find(item => item.fieldType === "CAPABILITY_AMOUNT");
        const field = capability && fields.get(capability.itemId);
        const differences = capability && capabilityDifferences(capability);
        const changes = {
          ...(differences?.amountChanged && field !== "REPRESENTATIVE_LICENSE" && capability?.afterValue?.amountKrw !== undefined
            ? { amountKrw: capability.afterValue.amountKrw } : {}),
          ...(differences?.licenseChanged && field !== "AMOUNT_KRW" && capability?.afterValue?.representativeLicense !== undefined
            ? { representativeLicense: capability.afterValue.representativeLicense } : {}),
        };
        if (decision === "ACCEPT") setProfile(current => ({ ...current,
          capabilities: capability && current.capabilities ? { ...current.capabilities, industries: current.capabilities.industries.map(i => ({
            ...i, assessments: i.assessments.map(a => a.assessmentId === current.capabilities?.representativeAssessmentId ? { ...a, ...changes } : a),
          })) } : current.capabilities,
          certifications: current.certifications ? { items: current.certifications.items.map(c => {
            const status = selected.find(item => item.fieldType === "PUBLIC_CERTIFICATION" && item.target.type === c.type)?.afterValue?.status;
            return status === "YES" || status === "NO" ? { ...c, status } : c;
          }) } : null,
        }));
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
export function PreviewAlerts({ frameId }: { frameId?: string }) {
  const { alerts, setAlerts } = useReferencePreview();
  const [category, setCategory] = useState<AlertCategory | "ALL">("ALL");
  const count = (key: AlertCategory) => alerts.filter(i => i.category === key).length;
  return <MyPageShell current="alerts" preview><BidAlertBoardView key={frameId} frameId={frameId} preview items={frameId === "2293:26421" ? [] : alerts} category={category} onCategory={setCategory} onRelease={async target => setAlerts(items => target.scope === "ALL" ? [] : items.filter(i => !target.bidNoticeIds.includes(i.bidNoticeId)))} counts={{ total: ["2293:24928", "2293:25410"].includes(frameId ?? "") ? 9 : alerts.length, general: ["2293:24928", "2293:25410"].includes(frameId ?? "") ? 9 : count("GENERAL"), corrected: count("CORRECTED"), closed: count("CLOSED"), resultCompleted: count("RESULT_COMPLETED") }} details={Object.fromEntries(alerts.map(i => [i.bidNoticeId, { agency: "경상남도 함양군", contract: "제한경쟁", amount: "28,250,000원" }]))} /></MyPageShell>;
}
