"use client";
import { useEffect, useRef, useState } from "react";
import { ActionButton, Field, fieldClass } from "@/components/ui/reference-controls";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { useCompanyTeamSession } from "@/features/team-preview/company-team-access";
import { CompanyProfileApiError, createCompanyCapability, deleteCompanyCapability, getCompanyPublicProcurementPerformances } from "@/data/company-profile/client";
import { searchIndustries } from "@/data/company-onboarding/client";
import { moneyLabel } from "@/data/company-profile/money";
import type { CompanyProfileDataStatus, CompanyPublicProcurementPerformancesResponse } from "@/data/company-profile/api-types";
import { dataStatusBadge } from "@/data/company-profile/data-status";
import { CompanyDataStatusBadge } from "./company-data-status-badge";
import type { ProfileScreenData } from "./company-profile-screen";

/** 실적이 없는 회사는 기본 정보에서 확인한 주력 업종에 첫 실적을 입력한다. */
export function assessmentEntry(data: ProfileScreenData) {
  if (!data.capabilities) return null;
  const { industries } = data.capabilities;
  if (industries.length) return { industries, primary: null };
  const primary = data.basic.primaryIndustry;
  return primary?.code.trim() && primary.name.trim() ? { industries, primary } : null;
}

export type AssessmentChange = { kind: "added" | "deleted"; assessmentId: string };

export function CompanyCapabilityManager({ data, onChanged, open = true, onClose, onPendingAddition, editLocked = false }: {
  editLocked?: boolean;
  onPendingAddition?: (pending: boolean) => void;
  data: ProfileScreenData; onChanged: (change?: AssessmentChange) => Promise<boolean>; open?: boolean; onClose?: () => void;
}) {
  const { accessToken, companyId } = useCompanyTeamSession();
  const entry = assessmentEntry(data);
  const industries = entry?.industries ?? [];
  const primary = entry?.primary;
  const [industryId, setIndustryId] = useState("");
  const [subject, setSubject] = useState("");
  const [amount, setAmount] = useState("");
  const [year, setYear] = useState("");
  const [license, setLicense] = useState("unknown");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [pendingCheck, setPendingCheck] = useState<"unknown" | AssessmentChange | null>(null);
  const checkingDeletion = pendingCheck !== "unknown" && pendingCheck?.kind === "deleted";
  const lock = useRef(false);
  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current || pendingCheck) return;
    let selectedId = industries.find(i => i.industryId === Number(industryId))?.industryId;
    if ((!selectedId && !primary) || !subject.trim() || !/^\d{1,20}$/.test(amount)) { setMessage("업종·평가 항목명과 20자리 이하 정수 금액을 확인해 주세요."); return; }
    lock.current = true; setBusy(true); setMessage("");
    try {
      if (primary) {
        // 기본 정보에 업종 ID가 없어 이름으로 검색하고 같은 코드의 ID만 사용한다.
        const result = await searchIndustries(accessToken, primary.name).catch(() => null);
        selectedId = result?.items.find(item => item.code === primary.code)?.industryId;
      }
      if (!selectedId) { setMessage("주력 업종을 확인하지 못했어요. 업종을 확인한 뒤 다시 시도해 주세요."); return; }
      const added = await createCompanyCapability(accessToken, companyId, { industryId: selectedId, assessmentSubjectName: subject.trim(), amountKrw: BigInt(amount).toString(), assessmentYear: year ? Number(year) : null, representativeLicense: license === "unknown" ? null : license === "yes" });
      setAmount(""); setSubject(""); setMessage("평가 항목을 추가했어요.");
      await checkList({ kind: "added", assessmentId: added.assessmentId });
    } catch (cause) {
      const unknown = !(cause instanceof CompanyProfileApiError) || cause.status >= 500;
      setPendingCheck(unknown ? "unknown" : null);
      onPendingAddition?.(unknown);
      setMessage(unknown ? "추가 결과를 확인하지 못했어요. 중복 추가를 막기 위해 목록을 새로 확인한 뒤 계속해 주세요." : "평가 항목을 추가하지 못했어요. 입력값과 권한을 확인해 주세요.");
    } finally { lock.current = false; setBusy(false); }
  }
  async function checkList(change: AssessmentChange | "unknown") {
    setPendingCheck(change);
    if (change === "unknown" || change.kind === "added") onPendingAddition?.(true);
    const partial = await onChanged(change === "unknown" ? undefined : change).catch(() => true);
    if (!partial) {
      setPendingCheck(null);
      onPendingAddition?.(false);
      if (change === "unknown" || change.kind === "added") onClose?.();
    }
    if (change === "unknown") {
      setMessage(partial ? "실적 목록을 확인하지 못했어요. 다시 확인해 주세요." : "최신 목록을 확인했어요. 동일 항목이 이미 추가됐는지 확인한 뒤 입력해 주세요.");
    } else if (change.kind === "deleted") {
      setMessage(partial ? "평가 항목은 삭제했지만 최신 목록을 확인하지 못했어요. 다시 확인해 주세요." : "평가 항목을 삭제했어요.");
    } else if (partial) {
      setMessage("평가 항목은 추가했지만 최신 목록을 확인하지 못했어요. 다시 확인해 주세요.");
    } else if (pendingCheck) {
      setMessage("추가한 평가 항목을 확인했어요.");
    }
  }
  async function retryRead() {
    if (lock.current || !pendingCheck) return;
    lock.current = true; setBusy(true);
    try { await checkList(pendingCheck); }
    finally { lock.current = false; setBusy(false); }
  }
  async function remove() {
    if (!deleting || lock.current || pendingCheck) return;
    lock.current = true; setBusy(true);
    try {
      await deleteCompanyCapability(accessToken, companyId, deleting);
      setDeleting(null);
      onClose?.();
      await checkList({ kind: "deleted", assessmentId: deleting });
    } catch { setDeleting(null); setMessage("삭제 결과를 확인하지 못했어요. 목록을 다시 확인해 주세요."); }
    finally { lock.current = false; setBusy(false); }
  }
  const help = entry
    ? (primary ? "주력 업종에 첫 실적을 등록할 수 있어요." : "이미 실적이 등록된 업종에 평가 항목을 추가할 수 있어요.")
    : (data.capabilities ? "주력 업종을 먼저 등록해 주세요." : "실적 정보를 다시 불러와 주세요.");
  // 창을 닫았다 다시 열어도 결과가 불분명한 등록은 다시 시도할 수 없다.
  if (!open) return checkingDeletion && !busy
    ? <ActionButton className="mt-4" tone="secondary" disabled={editLocked} onClick={retryRead}>삭제 결과 다시 확인</ActionButton>
    : null;
  if (deleting) return <ReferenceDialog key="delete" title="이 평가 항목을 삭제할까요?" onClose={() => { if (!busy) setDeleting(null); }} footer={<><ActionButton tone="secondary" disabled={busy} onClick={() => setDeleting(null)}>취소</ActionButton><ActionButton tone="danger" disabled={busy} onClick={() => void remove()}>평가 항목 삭제</ActionButton></>}><p>현재 저장된 항목을 즉시 삭제해요. 삭제할 평가 항목을 다시 확인해 주세요.</p></ReferenceDialog>;
  const content = <section className="mt-8 rounded-xl border border-grayscale-200 p-6">
    <h2 className="text-lg font-bold">실적 항목 추가·삭제</h2>
    {!checkingDeletion && <p className="my-3 text-sm text-grayscale-600">{help}</p>}
    {entry && !checkingDeletion && <form className="grid gap-4 sm:grid-cols-2" onSubmit={create}>
      <Field label="업종">
        <select aria-label="추가할 평가 업종" className={fieldClass} value={primary?.code ?? industryId}
          disabled={!!primary} onChange={e => setIndustryId(e.target.value)} required>
          {primary ? <option value={primary.code}>{primary.name}</option> : <option value="">업종 선택</option>}
          {industries.map(i => <option value={i.industryId} key={i.industryId}>{i.industryName}</option>)}
        </select>
      </Field>
      <Field label="평가 항목명"><input required className={fieldClass} value={subject} onChange={e => setSubject(e.target.value)} /></Field><Field label="평가액 (원)"><input required pattern="[0-9]{1,20}" maxLength={20} inputMode="numeric" className={fieldClass} value={amount} onChange={e => setAmount(e.target.value.replace(/\D/g, ""))} /></Field><Field label="평가연도 (미확인 시 비워 두기)"><input type="number" step="1" className={fieldClass} value={year} onChange={e => setYear(e.target.value)} /></Field><Field label="대표면허 여부"><select className={fieldClass} value={license} onChange={e => setLicense(e.target.value)}><option value="unknown">미확인</option><option value="yes">해당</option><option value="no">미해당</option></select></Field><ActionButton type="submit" disabled={busy || pendingCheck !== null}>평가 항목 추가</ActionButton></form>}
    <ul className="mt-5 space-y-3">{industries.flatMap(i => i.assessments.map(a => <li key={a.assessmentId} className="flex items-center justify-between gap-3"><span>{i.industryName} · {a.assessmentSubjectName} · {moneyLabel(a.amountKrw)}</span><ActionButton tone="danger" disabled={busy || pendingCheck !== null} onClick={() => setDeleting(a.assessmentId)}>항목 삭제</ActionButton></li>))}</ul>
    {message && <p className="mt-4" role="status">{message}</p>}
    {pendingCheck && <ActionButton tone="secondary" disabled={busy} onClick={retryRead}>{checkingDeletion ? "삭제 결과 다시 확인" : "추가 결과 다시 확인"}</ActionButton>}
  </section>;
  return onClose ? <ReferenceDialog title="시공능력평가" wide onClose={() => { if (!lock.current) onClose(); }}>{content}</ReferenceDialog> : content;
}

/** 2026-12-30 디자인 수정으로 회사 정보 관리 화면에서 뺐다. 다시 넣거나 옮길 수 있게 남겨 둔다. */
export function CompanyProcurementPerformance({ dataStatus }: { dataStatus?: CompanyProfileDataStatus | null } = {}) {
  const { accessToken, companyId } = useCompanyTeamSession();
  const [range, setRange] = useState<{ from?: number; to?: number }>({});
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<CompanyPublicProcurementPerformancesResponse | null>(null);
  const [hasPerformance, setHasPerformance] = useState(false);
  const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  useEffect(() => { let active = true; void getCompanyPublicProcurementPerformances(accessToken, companyId, range.from, range.to).then(next => { if (active) { setData(next); if (next.items.length) setHasPerformance(true); setError(""); } }).catch(() => { if (active) setError("공공조달 실적을 불러오지 못했어요. 현재연도 이내 최대 10년 범위인지 확인해 주세요."); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [accessToken, companyId, range, attempt]);
  // 시안에 없는 영역이라 확인된 실적이나 알려야 할 자료 상태·오류가 있을 때만 표시한다. 연도를 바꿔 실적이 없어져도 다시 조회할 수 있게 유지한다.
  if (!hasPerformance && !error && !dataStatusBadge(dataStatus)) return null;
  return <section className="mt-8"><h2 className="flex items-center gap-2 text-lg font-bold">공공조달 공사실적<CompanyDataStatusBadge status={dataStatus} /></h2><form className="my-4 flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); setLoading(true); setRange({ from: from ? Number(from) : undefined, to: to ? Number(to) : undefined }); }}><Field label="시작연도"><input type="number" min="1900" step="1" className={fieldClass} value={from} onChange={e => setFrom(e.target.value)} /></Field><Field label="종료연도"><input type="number" min="1900" step="1" className={fieldClass} value={to} onChange={e => setTo(e.target.value)} /></Field><ActionButton type="submit" disabled={loading}>실적 조회</ActionButton></form>
  {loading ? <p role="status">공공조달 실적을 불러오고 있어요.</p> : error ? <div role="alert">{error}<ActionButton onClick={() => { setLoading(true); setAttempt(a => a + 1); }}>다시 조회</ActionButton></div> : data && <><p className="text-sm text-grayscale-500">조회기간 {data.fromYear}년 ~ {data.toYear}년</p>{data.items.length ? <div className="overflow-x-auto"><table className="mt-3 w-full text-left text-sm"><thead><tr><th>기간</th><th>공사실적 건수</th><th>금액</th><th>자료 출처</th></tr></thead><tbody>{data.items.map(item => <tr key={`${item.basisYear}:${item.periodType}`}><td className="py-3">{item.periodStart} ~ {item.periodEnd}</td><td>{String(item.constructionContractCount)}</td><td>{moneyLabel(item.constructionContractAmountKrw)}</td><td>{item.linkSystemName}</td></tr>)}</tbody></table></div> : <p className="py-4">확인된 공공조달 실적이 없어요.</p>}</>}
  </section>;
}
