"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { ActionButton } from "@/components/ui/reference-controls";
import { FigmaToast } from "@/components/ui/figma-page";
import { CompanyProfileScreen, type ProfileDraft, type ProfileScreenData } from "./company-profile-screen";
import { useCompanyPhotoNotice } from "./company-photo-notice";
import { CompanyProfilePartialDialog, CompanyProfileRefreshLoading } from "./company-profile-dialogs";
import { useCompanyTeamSession, type CompanyTeamSession } from "@/features/team-preview/company-team-access";
import * as api from "@/data/company-profile/client";
import { enrichmentMessage, hasCompanyInformationOnly, hasSuccessfulProfileRefresh } from "@/data/company-profile/enrichment";
import { basicInformationChanged, basicInformationRequest } from "@/data/company-profile/basic-information";
import { profilePhotoErrorMessage, uploadCompanyProfilePhoto } from "@/data/company-profile/profile-photo";
import { searchIndustries } from "@/data/company-onboarding/client";
import { assessmentEntry, type AssessmentChange, CompanyCapabilityManager, CompanyProcurementPerformance } from "./company-profile-extra";
import { useRouter } from "@/lib/fixture-aware-router";
import type { CapabilityField, ProfileProposal, CompanyProfileDataStatusesResponse, CompanyProfileEnrichmentRunResponse } from "@/data/company-profile/api-types";

const upToDateMessage = "이미 최신 정보로 유지되고 있어요!";
type RefreshDialog = "loading" | "updates" | "partial" | null;

const seoulYearMonth = new Intl.DateTimeFormat("en", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric" });

function dashboardBanner({ basic, capabilities }: ProfileScreenData, hasPermission: CompanyTeamSession["hasPermission"]) {
  if (!hasPermission("COMPANY_INFORMATION_VIEW")) return;
  const unverified = basic.verificationStatus === "UNVERIFIED";
  if (!unverified && basic.verificationStatus !== "VERIFIED") return;
  if (hasPermission("COMPANY_INFORMATION_REFRESH_REQUEST")) {
    const { year, month } = Object.fromEntries(seoulYearMonth.formatToParts(new Date()).map(part => [part.type, Number(part.value)]));
    const assessments = capabilities?.industries.flatMap(industry => industry.assessments);
    if (month >= 8 && assessments?.length && assessments.every(item => item.assessmentYear !== null && item.assessmentYear < year)) {
      return "refresh";
    }
  }
  if (unverified && hasPermission("COMPANY_VERIFICATION_DOCUMENT_MANAGE")) return "verify";
}

export function CompanyProfileController({ view = "dashboard" }: { view?: "dashboard" | "detail" | "edit" }) {
  const router = useRouter();
  const { accessToken, accountId, companyId, hasPermission } = useCompanyTeamSession();
  const photoNotice = useCompanyPhotoNotice();
  const detailNotice = view === "detail" ? photoNotice : null;
  const pendingPhoto = useRef<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<ProfileScreenData | null>(null);
  const [busy, setBusy] = useState(false);
  const mutationLock = useRef(false);
  const lastDecisionReadPartial = useRef(false);
  const [run, setRun] = useState<CompanyProfileEnrichmentRunResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [decisionToast, setDecisionToast] = useState("");
  const [photoToast, setPhotoToast] = useState<"pending" | "visible" | null>(null);
  const [editConfirmationOpen, setEditConfirmationOpen] = useState(false);
  const [refreshDialog, setRefreshDialog] = useState<RefreshDialog>(null);
  const [formRevision, setFormRevision] = useState(0);
  const [dataStatuses, setDataStatuses] = useState<CompanyProfileDataStatusesResponse | null>(null);
  const canEdit = hasPermission("COMPANY_INFORMATION_EDIT");
  const canReview = hasPermission("COMPANY_INFORMATION_CHANGE_REVIEW");
  const fetchProfile = useCallback(async () => {
    const results = await Promise.allSettled([
      api.getCompanyBasicProfile(accessToken, companyId),
      api.getCompanyConstructionCapabilities(accessToken, companyId),
      api.getCompanyPublicCertifications(accessToken, companyId),
      api.getCompanyBidNoticePreference(accessToken, companyId),
      canReview ? api.getCompanyProfileChangeProposals(accessToken, companyId) : Promise.resolve({ items: [] }),
    ]);
    if (results[0].status === "rejected") throw results[0].reason;
    const data: ProfileScreenData = { basic: results[0].value, capabilities: results[1].status === "fulfilled" ? results[1].value : null,
      certifications: results[2].status === "fulfilled" ? results[2].value : null,
      preference: results[3].status === "fulfilled" ? results[3].value.preferredBidNoticeAmountRange : null,
      proposals: results[4].status === "fulfilled" ? results[4].value.items : [],
    };
    return { data, partial: results.some(r => r.status === "rejected"), proposalsFailed: results[4].status === "rejected" };
  }, [accessToken, companyId, canReview]);
  const applySnapshot = useCallback((snapshot: Awaited<ReturnType<typeof fetchProfile>>) => {
    setData(current => {
      const next = snapshot.data;
      if (!current || current.basic.companyId !== next.basic.companyId) return next;
      // 실적을 기다리는 동안 사진 확정 응답이 먼저 반영될 수 있다.
      const { profilePhotoUrl, updatedAt } = current.basic;
      return {
        ...next,
        basic: Date.parse(updatedAt) > Date.parse(next.basic.updatedAt) ? { ...next.basic, profilePhotoUrl, updatedAt } : next.basic,
        proposals: snapshot.proposalsFailed ? current.proposals : next.proposals,
      };
    });
    if (!snapshot.partial) setFormRevision(v => v + 1);
  }, []);
  async function load() { const snapshot = await fetchProfile(); applySnapshot(snapshot); return snapshot.partial; }
  const toastHidden = refreshDialog !== null || loading || !data;
  // 처음부터 가려진 안내만 기다린다. 이미 표시한 사진 안내는 다른 화면에 가려질 때 끝낸다.
  const canShowPhoto = !toastHidden && !decisionToast && !(editConfirmationOpen && canEdit);
  if (photoToast === "pending" && canShowPhoto) setPhotoToast("visible");
  if (photoToast === "visible" && !canShowPhoto) setPhotoToast(null);
  const toast = toastHidden ? "" : decisionToast || (photoToast === "visible" ? "프로필 사진을 변경했어요!" : "");
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      if (decisionToast) setDecisionToast("");
      else setPhotoToast(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [toast, decisionToast]);
  function retryProfile() {
    setLoading(true);
    if (view === "detail") {
      setRetry(value => value + 1);
      return;
    }
    void load().then(partial => setMessage(partial ? "일부 정보를 불러오지 못했어요. 다시 불러오기를 눌러 주세요." : ""))
      .catch(() => setMessage("회사 정보를 불러오지 못했어요.")).finally(() => setLoading(false));
  }
  const hasLoadedProfile = useEffectEvent(() => data !== null && !loading);
  useEffect(() => {
    let active = true;
    const scope = `${accountId}:${companyId}`;
    const confirmed = detailNotice?.consume({ accountId, companyId });
    // 첫 조회가 실패하면 이 상세 화면의 재시도까지만 알림을 보관한다.
    if (confirmed) pendingPhoto.current = scope;
    else if (!detailNotice || pendingPhoto.current !== scope) pendingPhoto.current = null;
    const photoOnly = confirmed && hasLoadedProfile();
    async function readProfile() {
      if (photoOnly) {
        // 열린 상세에서는 사진 때문에 새로 승인한 실적과 제안 상태를 덮어쓰지 않는다.
        const { profilePhotoUrl, updatedAt } = await api.getCompanyBasicProfile(accessToken, companyId);
        if (!active) return;
        setData(current => {
          if (!current || Date.parse(current.basic.updatedAt) > Date.parse(updatedAt)) return current;
          return { ...current, basic: { ...current.basic, profilePhotoUrl, updatedAt } };
        });
      } else {
        const snapshot = await fetchProfile();
        if (!active) return;
        if (view === "detail") applySnapshot(snapshot);
        else setData(snapshot.data);
        if (snapshot.partial) setMessage("일부 정보를 불러오지 못했어요. 다시 불러오기를 눌러 주세요.");
        else if (view === "detail") setMessage("");
      }
      if (pendingPhoto.current === scope) {
        pendingPhoto.current = null;
        setPhotoToast("pending");
      }
    }
    void readProfile().catch(() => { if (active) setMessage("회사 정보를 불러오지 못했어요."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchProfile, applySnapshot, view, detailNotice, accountId, companyId, accessToken, retry]);
  /** 사진을 올리고 확정 응답의 기본 정보로 화면을 바꾼다. 실패하면 서버 사진이 그대로라 화면도 기존 사진을 유지한다. */
  async function uploadPhoto(file: File): Promise<string> {
    if (!canEdit) return "회사 정보를 수정할 권한이 없어요.";
    if (!data) return "회사 정보를 불러온 뒤 다시 시도해 주세요.";
    if (mutationLock.current) return "다른 저장이 끝난 뒤 다시 시도해 주세요.";
    mutationLock.current = true;
    try {
      const basic = await uploadCompanyProfilePhoto(accessToken, companyId, file);
      photoNotice?.confirm({ accountId, companyId });
      setData(current => current ? { ...current, basic } : current);
      return "프로필 사진을 바꿨어요.";
    } catch (error) {
      return profilePhotoErrorMessage(error);
    } finally {
      mutationLock.current = false;
    }
  }
  // 자료 상태는 회사 정보 관리 화면의 보조 표시다. 회사 정보를 다시 읽거나 재조회 상태가 바뀌면 함께 다시 읽고,
  // 실패하면 배지 없이 기존 화면을 그대로 둔다.
  const runStatus = run?.status;
  useEffect(() => {
    if (view !== "detail" || !data) return;
    let active = true;
    void api.getCompanyProfileDataStatuses(accessToken, companyId).then(next => { if (active) setDataStatuses(next); }).catch(() => { if (active) setDataStatuses(null); });
    return () => { active = false; };
  }, [accessToken, companyId, view, data, runStatus]);
  // 실적 추가·삭제는 편집 중인 회사 정보나 입력 폼을 초기화하지 않는다.
  async function reloadAssessments(change?: AssessmentChange) {
    // 삭제 응답이 성공했으면 목록 조회가 늦거나 실패해도 해당 항목을 다시 저장하지 않는다.
    if (change?.kind === "deleted") {
      setData(current => {
        const previous = current?.capabilities;
        if (!current || !previous) return current;
        const industries = previous.industries.map(i => ({
          ...i, assessments: i.assessments.filter(a => a.assessmentId !== change.assessmentId),
        }));
        const removedPrimary = previous.representativeAssessmentId === change.assessmentId;
        return { ...current, capabilities: { ...previous, industries,
          representativeAssessmentId: removedPrimary ? null : previous.representativeAssessmentId,
          representativeStatus: removedPrimary ? "UNDETERMINED" : previous.representativeStatus,
        } };
      });
    }
    const capabilities = await api.getCompanyConstructionCapabilities(accessToken, companyId);
    if (change) {
      const present = capabilities.industries.some(i => i.assessments.some(a => a.assessmentId === change.assessmentId));
      if (present !== (change.kind === "added")) return true;
    }
    setData(current => current && { ...current, capabilities });
    return false;
  }
  async function save(draft: ProfileDraft) {
    if (!data || !canEdit || mutationLock.current) return;
    mutationLock.current = true;
    setBusy(true); setMessage("");
    // Apply acknowledged responses one by one so a later failure cannot cause stale-version retries.
    let current = data;
    let savedCount = 0;
    try {
      // 주력업종·주소·개업일은 PUT 한 번으로 저장되고, 실패하면 서버에서 아무것도 바뀌지 않는다.
      if (draft.basicInformation && basicInformationChanged(current.basic, draft.basicInformation)) {
        const built = basicInformationRequest(draft.basicInformation);
        if (!built.ok) { setMessage(built.message); return; }
        const basic = await api.updateCompanyBasicInformation(accessToken, companyId, built.request);
        current = { ...current, basic }; setData(current); savedCount++;
      }
      if (draft.telephoneNumber !== (current.basic.telephoneNumber ?? "")) {
        const contact = await api.updateCompanyContactInformation(accessToken, companyId, draft.telephoneNumber.trim() || null);
        current = { ...current, basic: { ...current.basic, ...contact } }; setData(current); savedCount++;
      }
      for (const industry of current.capabilities?.industries ?? []) {
        for (const item of industry.assessments) {
          const value = draft.assessments[item.assessmentId];
          if (!value || value.amountKrw === String(item.amountKrw) && value.assessmentYear === item.assessmentYear && value.representativeLicense === item.representativeLicense) continue;
          const { version, ...changes } = value;
          const updated = await api.updateCompanyCapability(accessToken, companyId, item.assessmentId, changes, version);
          current = { ...current, capabilities: { ...current.capabilities!, industries: current.capabilities!.industries.map(i => ({ ...i, assessments: i.assessments.map(a => a.assessmentId === item.assessmentId ? updated : a) })) } }; setData(current); savedCount++;
        }
      }
      for (const item of current.certifications?.items ?? []) {
        const before = item.status === "UNKNOWN" ? null : item.status === "YES";
        if (!(item.type in draft.certifications) || draft.certifications[item.type] === before) continue;
        const updated = await api.updateCompanyCertification(accessToken, companyId, item.type, draft.certifications[item.type], item.version);
        current = { ...current, certifications: { items: current.certifications!.items.map(c => c.type === item.type ? updated : c) } }; setData(current); savedCount++;
      }
      if (draft.preference && draft.preference !== current.preference) {
        const updated = await api.updateCompanyBidPreference(accessToken, companyId, draft.preference);
        current = { ...current, preference: updated.preferredBidNoticeAmountRange }; setData(current); savedCount++;
      }
      setMessage(savedCount ? "회사 정보 변경사항을 저장했어요." : "서버에 저장할 변경사항이 없어요.");
      if (view === "edit") router.replace("/my/company");
    } catch (error) {
      setMessage(`${savedCount ? `${savedCount}개 항목은 저장했어요. 나머지 ` : ""}변경사항을 저장하지 못했어요. ${saveFailureReason(error)}`);
    } finally { mutationLock.current = false; setBusy(false); }
  }
  async function refresh() {
    if (mutationLock.current) return;
    mutationLock.current = true; setBusy(true); setRefreshDialog("loading"); setDecisionToast(""); setMessage("");
    let result: RefreshDialog = null;
    try {
      let current = run && ["PENDING", "RUNNING"].includes(run.status) ? await api.getCompanyProfileEnrichmentRun(accessToken, companyId, run.id) : await api.createCompanyProfileEnrichmentRun(accessToken, companyId, crypto.randomUUID());
      setRun(current);
      for (let attempt = 0; attempt < 30 && ["PENDING", "RUNNING"].includes(current.status); attempt++) {
        await new Promise(resolve => setTimeout(resolve, 2000));
        current = await api.getCompanyProfileEnrichmentRun(accessToken, companyId, current.id); setRun(current);
      }
      const snapshot = await fetchProfile(); applySnapshot(snapshot);
      const pending = !snapshot.proposalsFailed && snapshot.data.proposals.some(proposal => proposal.items.some(item => item.status === "PENDING"));
      if (current.status === "COMPLETED" && pending && canReview) result = "updates";
      else if (canReview && !snapshot.partial && !pending && hasSuccessfulProfileRefresh(current)) {
        setDecisionToast(upToDateMessage);
        return;
      } else if (!snapshot.partial && canEdit && hasCompanyInformationOnly(current) && assessmentEntry(snapshot.data)) {
        result = "partial";
        return;
      }
      setMessage(`${enrichmentMessage(current)}${snapshot.partial ? " 일부 회사 정보를 불러오지 못했어요. 다시 불러오기를 눌러 주세요." : ""}`);
    } catch { setMessage("최근 정보를 확인하지 못했어요. 잠시 후 다시 시도해 주세요."); }
    finally { mutationLock.current = false; setBusy(false); setRefreshDialog(result); }
  }
  async function decide(proposal: ProfileProposal, ids: string[], decision: "ACCEPT" | "REJECT", fields: ReadonlyMap<string, CapabilityField>) {
    if (mutationLock.current) return;
    mutationLock.current = true; setBusy(true); setDecisionToast("");
    try {
      const items = proposal.items.filter(item => ids.includes(item.itemId)).map(item => ({
        itemId: item.itemId, expectedVersion: item.version, decision,
        ...(decision === "ACCEPT" && fields.has(item.itemId) ? { acceptedCapabilityField: fields.get(item.itemId) } : {}),
      }));
      const acknowledged = await api.decideCompanyProfileProposal(accessToken, companyId, proposal.proposalId, items);
      setData(current => current ? { ...current, proposals: current.proposals.map(item => item.proposalId === acknowledged.proposal.proposalId ? acknowledged.proposal : item) } : current);
      // A read failure after an acknowledged write must not invite resubmitting that write.
      let partial = true;
      try { partial = await load(); } catch { /* Keep the acknowledged proposal and offer a read-only retry. */ }
      lastDecisionReadPartial.current = partial;
      setMessage(partial ? "결정은 저장했지만 일부 최신 정보를 불러오지 못했어요." : "");
    } catch (cause) {
      if (cause instanceof api.CompanyProfileApiError && cause.status === 409) {
        // Keep the server's newest proposal even if the subsequent list read fails.
        const conflict = cause.data as { proposal?: ProfileProposal; conflictReason?: string } | undefined;
        if (conflict?.proposal) setData(current => current ? { ...current, proposals: current.proposals.map(p => p.proposalId === conflict.proposal!.proposalId ? conflict.proposal! : p) } : current);
        try { await load(); } catch { setMessage("최신 제안 목록을 불러오지 못했어요. 다시 불러오기를 눌러 주세요."); }
        throw new Error("다른 사용자가 정보를 변경했어요. 최신 값을 확인한 뒤 항목을 다시 선택해 주세요.");
      }
      throw cause;
    } finally { mutationLock.current = false; setBusy(false); }
  }
  const onSearchIndustries = useCallback(async (keyword: string) => (await searchIndustries(accessToken, keyword)).items, [accessToken]);
  if (refreshDialog === "loading") return <CompanyProfileRefreshLoading unverified={data?.basic.verificationStatus !== "VERIFIED"} />;
  if (refreshDialog === "partial" && canEdit) {
    return <CompanyProfilePartialDialog onClose={() => setRefreshDialog(null)} onConfirm={() => {
      setRefreshDialog(null);
      router.push("/my/company/edit");
    }} />;
  }
  if (loading) return <p role="status" className="py-20 text-center text-grayscale-600">회사 정보를 불러오고 있어요.</p>;
  if (!data) return <div className="py-20 text-center"><p role="alert" className="mb-5">{message}</p><ActionButton onClick={retryProfile}>다시 불러오기</ActionButton></div>;
  if (view === "edit" && !canEdit) return <p className="py-20 text-center">회사 정보를 수정할 권한이 없어요.</p>;
  const banner = view === "dashboard" ? dashboardBanner(data, hasPermission) : undefined;
  return <><CompanyProfileScreen banner={banner} key={view === "edit" ? formRevision : 0} data={data} view={view} canEdit={canEdit} onSearchIndustries={onSearchIndustries} onUploadPhoto={uploadPhoto} canReview={canReview} canRefresh={hasPermission("COMPANY_INFORMATION_REFRESH_REQUEST")} busy={busy} message={message} onSave={save} onRefresh={refresh} onDecide={decide} dataStatuses={view === "detail" ? dataStatuses : null} editConfirmationOpen={editConfirmationOpen} onEditConfirmationOpenChange={setEditConfirmationOpen} updatesOpen={refreshDialog === "updates"} onUpdatesOpenChange={open => setRefreshDialog(open ? "updates" : null)} onDecisionsComplete={decision => { if (!lastDecisionReadPartial.current) setDecisionToast(decision === "ACCEPT" ? "정보가 새롭게 업데이트되었어요!" : "선택한 회사 정보를 유지했어요."); }} />{toast && <FigmaToast icon={toast === upToDateMessage ? "exclamation" : "check_circle"}>{toast}</FigmaToast>}{run && <section className="mt-4 rounded-lg bg-grayscale-50 p-4" aria-label="회사 정보 조회 결과"><ul>{run.steps?.map(step => <li key={step.type}>{({ NARA_REGISTERED_INDUSTRIES: "등록 업종", G2B_CAPABILITY_REPORT: "조달업체 정보", PUBLIC_PROCUREMENT_CONSTRUCTION_PERFORMANCE: "공공조달 실적" } as Record<string, string>)[step.type] ?? step.type}: {({ SUCCESS: "확인 완료", NO_DATA: "자료 없음", IDENTITY_MISMATCH: "회사 정보 불일치", PERMANENT_FAILURE: "조회 실패", CANCELLED: "취소", TRANSIENT_FAILURE: "재시도 대기", PENDING: "대기", RUNNING: "조회 중" } as Record<string, string>)[step.status] ?? "확인 중"}</li>)}</ul>{["PENDING", "RUNNING"].includes(run.status) && <ActionButton disabled={busy} onClick={() => void refresh()}>진행 상태 확인</ActionButton>}</section>}{view === "edit" && canEdit && <CompanyCapabilityManager data={data} onChanged={reloadAssessments} />}{view === "detail" && <CompanyProcurementPerformance dataStatus={dataStatuses?.publicProcurementPerformance} />}{message.includes("불러오") || message.includes("다시 불러온") ? <ActionButton className="mt-4" tone="secondary" onClick={retryProfile}>다시 불러오기</ActionButton> : null}</>;
}

/** 저장 실패 이유를 상태별로 알려 준다. 입력 오류(400)는 서버가 보낸 설명을 그대로 보여 준다. */
function saveFailureReason(error: unknown): string {
  if (!(error instanceof api.CompanyProfileApiError)) return "입력값과 권한을 확인한 뒤 다시 시도해 주세요.";
  if (error.status === 409) return "다른 사용자가 변경한 정보가 있어요. 다시 불러온 뒤 수정해 주세요.";
  if (error.status === 403) return "회사 정보를 수정할 권한이 없어요.";
  if (error.status === 400) return error.serverMessage ? `입력값을 확인해 주세요: ${error.serverMessage}` : "입력값을 확인해 주세요.";
  return "입력값과 권한을 확인한 뒤 다시 시도해 주세요.";
}
