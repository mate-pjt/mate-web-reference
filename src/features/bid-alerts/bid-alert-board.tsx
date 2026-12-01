"use client";

import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { RightArrowIcon } from "@/components/icons";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "@/lib/fixture-aware-router";
import { FigmaPageHeading, FigmaToast } from "@/components/ui/figma-page";
import { MyPageShell } from "@/components/my-page-shell";
import { ActionButton } from "@/components/ui/reference-controls";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { getBidAlerts, setBidAlert, type BidAlert, type AlertCategory, type AlertCounts } from "@/data/bid-alerts/client";
import { getCompanyProfileChangeProposals } from "@/data/company-profile/client";

import { alertCategories, readAlertBatch, type AlertCursors } from "@/data/bid-alerts/pagination";
import { loadPublicBidDetail } from "@/data/bids/detail-reader";
import { bidTypeLabels, formatAmount, formatDate, contractMethodLabels } from "@/components/bids/bid-detail-presentation";
type CardDetails = { bidType?: "CONSTRUCTION" | "GOODS" | "SERVICE"; agency: string; contract: string; amount: string };

const categories: { key: AlertCategory | "ALL"; label: string; icon: string; count: keyof AlertCounts }[] = [
  { key: "ALL", label: "전체", icon: "bid_all", count: "total" }, { key: "GENERAL", label: "일반", icon: "bid_ing", count: "general" },
  { key: "CORRECTED", label: "정정", icon: "fix", count: "corrected" }, { key: "CLOSED", label: "마감", icon: "siren", count: "closed" }, { key: "RESULT_COMPLETED", label: "개찰 완료", icon: "gold_trophy", count: "resultCompleted" },
];
export function BidAlertBoard() {
  const { authentication, status, refreshAuthentication } = useAuthSession();
  if (status === "loading") return <p className="py-20 text-center">로그인 정보를 확인하고 있어요.</p>;
  if (status === "error") return <div role="alert" className="py-20 text-center">로그인 정보를 확인하지 못했어요.<ActionButton onClick={() => void refreshAuthentication().catch(() => undefined)}>다시 시도</ActionButton></div>;
  if (!authentication) return <div className="py-20 text-center"><p className="mb-5">로그인하고 관심 공고의 소식을 받아보세요.</p><Link href="/auth?returnTo=/my/alerts" className="rounded-lg bg-primary-400 px-6 py-3 text-white">로그인</Link></div>;
  return <AuthenticatedAlertBoard key={`${authentication.account.id}:${authentication.companyContext?.companyId ?? "none"}`} token={authentication.accessToken} companyId={authentication.companyContext?.companyId} />;
}
function AuthenticatedAlertBoard({ token, companyId }: { token: string; companyId?: number }) {
  const [category, setCategory] = useState<AlertCategory | "ALL">("ALL");
  const [hasCompanyUpdates, setHasCompanyUpdates] = useState(false);
  useEffect(() => {
    if (!companyId) return;
    let active = true;
    void getCompanyProfileChangeProposals(token, companyId).then(result => {
      if (active) setHasCompanyUpdates(result.items.some(proposal => proposal.items.some(item => item.status === "PENDING")));
    }).catch(() => { if (active) setHasCompanyUpdates(false); });
    return () => { active = false; };
  }, [companyId, token]);
  return <AlertPage key={category} token={token} category={category} onCategory={setCategory} hasCompanyUpdates={hasCompanyUpdates} />;
}
function AlertPage({ token, category, onCategory, hasCompanyUpdates }: { token: string; category: AlertCategory | "ALL"; onCategory: (category: AlertCategory | "ALL") => void; hasCompanyUpdates: boolean }) {
  const { logout } = useAuthSession();
  const router = useRouter();
  const [logoutOpen, setLogoutOpen] = useState(false), [logoutError, setLogoutError] = useState("");
  const [items, setItems] = useState<BidAlert[]>([]);
  const [counts, setCounts] = useState<AlertCounts>({ total: 0, general: 0, corrected: 0, closed: 0, resultCompleted: 0 });
  const [details, setDetails] = useState<Record<number, CardDetails>>({});
  const [hasMore, setHasMore] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [pageError, setPageError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const detailCache = useRef<Record<number, CardDetails>>({});
  const detailRequest = useRef<AbortController | null>(null);
  const cursors = useRef<AlertCursors>({});
  const currentItems = useRef<BidAlert[]>([]);
  const request = useRef<AbortController | null>(null);
  const mutation = useRef<AbortController | null>(null);
  const keys = category === "ALL" ? alertCategories : [category];

  useEffect(() => {
    const controller = new AbortController(); request.current = controller;
    void readAlertBatch({}, category === "ALL" ? alertCategories : [category], (key, page) => getBidAlerts(token, key, page, controller.signal))
      .then(result => {
        if (controller.signal.aborted) return;
        cursors.current = result.cursors; currentItems.current = result.items;
        setItems(result.items); setHasMore(result.hasMore); if (result.counts) setCounts(result.counts); setError("");
      }).catch(() => { if (!controller.signal.aborted) setError("공고 알림을 불러오지 못했어요. 다시 시도해 주세요."); })
      .finally(() => { if (!controller.signal.aborted) { request.current = null; setLoading(false); } });
    return () => { controller.abort(); request.current?.abort(); mutation.current?.abort(); };
  }, [token, category, attempt]);

  useEffect(() => {
    const controller = new AbortController();
    detailRequest.current = controller;
    const pending = items.filter(item => !detailCache.current[item.bidNoticeId]);
    void Promise.all(Array.from({ length: Math.min(4, pending.length) }, async () => {
      while (pending.length && !controller.signal.aborted) {
        const item = pending.shift()!;
        try {
          const detail = await loadPublicBidDetail(item.bidNoticeId, undefined, controller.signal);
          if (controller.signal.aborted) return;
          const card: CardDetails = {
            bidType: detail.header.bidType,
            agency: detail.agencies.demandAgency.name ?? detail.agencies.noticeAgency.name ?? "미제공",
            contract: detail.procedure.contractMethod ? contractMethodLabels[detail.procedure.contractMethod] : "미제공",
            amount: formatAmount(detail.amount.estimatedPrice),
          };
          detailCache.current[item.bidNoticeId] = card;
          setDetails(previous => ({ ...previous, [item.bidNoticeId]: card }));
        } catch { /* A missing public detail must not remove the subscription card. */ }
      }
    }));
    return () => controller.abort();
  }, [items]);

  function reload() { request.current?.abort(); mutation.current?.abort(); detailRequest.current?.abort(); detailCache.current = {}; setDetails({}); setLoading(true); setError(""); setPageError(false); setAttempt(v => v + 1); }
  async function more() {
    if (request.current || loading) return;
    const controller = new AbortController(); request.current = controller; setLoading(true); setError(""); setPageError(false);
    try {
      const result = await readAlertBatch(cursors.current, keys, (key, page) => getBidAlerts(token, key, page, controller.signal), new Set(currentItems.current.map(item => item.bidNoticeId)));
      if (controller.signal.aborted) return;
      cursors.current = result.cursors; currentItems.current = [...currentItems.current, ...result.items];
      setItems(currentItems.current); setHasMore(result.hasMore);
    } catch { if (!controller.signal.aborted) { setPageError(true); setError("다음 공고를 불러오지 못했어요. 다시 시도해 주세요."); } }
    finally { if (!controller.signal.aborted) { request.current = null; setLoading(false); } }
  }
  async function remove(ids: number[]) {
    const controller = new AbortController(); mutation.current = controller;
    const results = await Promise.allSettled(ids.map(id => setBidAlert(token, id, false, controller.signal)));
    if (controller.signal.aborted) throw new Error("계정 또는 조회 화면이 변경됐어요.");
    const removed = new Set(ids.filter((_, index) => results[index].status === "fulfilled"));
    currentItems.current = currentItems.current.filter(item => !removed.has(item.bidNoticeId)); setItems(currentItems.current);
    mutation.current = null; reload();
    if (results.some(result => result.status === "rejected")) throw new Error("일부 공고의 알림을 해제하지 못했어요. 목록을 확인하고 다시 선택해 주세요.");
  }
  return <MyPageShell current="alerts" onLogout={() => { setLogoutError(""); setLogoutOpen(true); }}><BidAlertBoardView items={items} counts={counts} category={category} onCategory={onCategory} onRemove={remove} loading={loading} details={details} loadError={Boolean(error)} hasCompanyUpdates={hasCompanyUpdates} />{error ? <div role="alert" className="mt-6 text-center text-sm text-danger">{error}<ActionButton className="ml-3" tone="secondary" onClick={() => pageError ? void more() : reload()}>다시 시도</ActionButton></div> : null}{hasMore && !error ? <ActionButton className="mx-auto mt-8 block" tone="secondary" disabled={loading} onClick={() => void more()}>더 보기</ActionButton> : null}
    {logoutOpen && <ReferenceDialog variant="notice" offsetY={2} title="정말 로그아웃하시겠어요?" onClose={() => setLogoutOpen(false)} footer={<><button className="bg-grayscale-50 text-grayscale-600" onClick={() => void logout().then(() => router.push("/")).catch(() => setLogoutError("로그아웃에 실패했어요. 다시 시도해 주세요."))}>로그아웃하기</button><ActionButton onClick={() => setLogoutOpen(false)}>취소</ActionButton></>}>안전하게 로그아웃한 뒤, 첫 화면으로 돌아갈게요!{logoutError && <p role="alert" className="mt-3 text-danger">{logoutError}</p>}</ReferenceDialog>}
  </MyPageShell>;
}
export function BidAlertBoardView({ items, counts, category, onCategory, onRemove, loading = false, preview = false, details = {}, frameId, loadError = false, hasCompanyUpdates = false }: {
  items: readonly BidAlert[]; counts: AlertCounts; category: AlertCategory | "ALL"; onCategory: (v: AlertCategory | "ALL") => void;
  onRemove: (ids: number[]) => Promise<void>; loading?: boolean; preview?: boolean; frameId?: string; loadError?: boolean;
  details?: Record<number, CardDetails>;
  hasCompanyUpdates?: boolean;
}) {
  const initialEdit = ["2290:26111", "2293:24928", "2293:25410"].includes(frameId ?? "");
  const [editing, setEditing] = useState(initialEdit);
  const [selectedIds, setSelected] = useState<number[]>(["2293:24928", "2293:25410"].includes(frameId ?? "") ? items.map(i => i.bidNoticeId) : []);
  const selected = selectedIds.filter(id => items.some(item => item.bidNoticeId === id));
  const [confirm, setConfirm] = useState(frameId === "2293:25410");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [message, setMessage] = useState(frameId === "2293:26421" ? "공고 알림을 해제했어요!" : "");
  const shown = items.filter(i => category === "ALL" || i.category === category);
  async function remove() { if (busy || !selected.length) return; setBusy(true); setError(""); try { await onRemove(selected); setSelected([]); setEditing(false); setConfirm(false); setMessage("공고 알림을 해제했어요!"); } catch (e) { setError(e instanceof Error ? e.message : "알림을 해제하지 못했어요."); } finally { setBusy(false); } }
  const toggle = (id: number) => setSelected(current => current.includes(id) ? current.filter(i => i !== id) : [...current, id]);
  return <div data-figma-screen={frameId}>
    {shown.length || loading || category !== "ALL" ? <>
      <FigmaPageHeading title="놓치고 있는 공고의 소식이 있을까요?" description="입찰공고 정정, 마감, 개찰 현황까지, 공고의 소식을 한곳에 모았어요!" />
      {(frameId === "2302:26429" || hasCompanyUpdates) && <Link href={preview ? "/preview/my/company" : "/my/company"} className="mt-8 flex h-[86px] items-center gap-4 rounded-2xl bg-primary-1000 px-6 text-lg font-bold leading-[25px] text-white"><Image src="/icon/24dp/important.svg" width={32} height={32} alt="" /><span>{preview ? "해가 바뀌어 새로워진 우리 회사 정보를 가장 최신 정보로 업데이트해보세요!" : "새로 확인된 우리 회사 정보를 확인하고 최신 정보로 업데이트해보세요!"}</span><span className="ml-auto flex h-[38px] items-center gap-1 px-4 text-base font-semibold leading-[22px] text-[#bfd8fc]"><span className="w-[119px]">최신 정보 불러오기</span><RightArrowIcon className="size-4" /></span></Link>}
      <div className={`mt-8 flex flex-wrap gap-2 ${editing ? "opacity-40" : ""}`}>{categories.map((c, index) => <button key={c.key} disabled={editing} onClick={() => { onCategory(c.key); setSelected([]); }} style={{ minWidth: index < 2 ? 116 : index === 4 ? 135 : 100 }} className={`flex h-[45px] items-center gap-2 rounded-xl px-[18px] text-lg font-bold leading-[25px] ${index === 1 ? "ml-[26px]" : ""} ${category === c.key ? "bg-[#222529] text-white" : "bg-grayscale-50 text-[#2e3338]"}`} aria-pressed={category === c.key}><Image src={`/icon/24dp/${c.icon}.svg`} width={24} height={24} alt="" /><span className="inline-flex gap-1"><span className={c.key === "RESULT_COMPLETED" ? "w-[67px]" : "w-8"}>{c.label}</span>{counts[c.count] > 0 ? <span className="min-w-3">{counts[c.count]}</span> : null}</span></button>)}</div>
      <div className="mb-4 mt-6 flex h-[38px] items-center justify-between gap-3"><div>{editing && <button title={hasMoreSelectionHint(preview, shown.length, counts.total)} className="h-[38px] rounded-lg border border-grayscale-200 px-[15px] text-base font-semibold leading-[22px] text-grayscale-800" onClick={() => setSelected(shown.every(i => selected.includes(i.bidNoticeId)) ? [] : shown.map(i => i.bidNoticeId))}><span className="inline-block w-14">전체선택</span></button>}</div><div className="flex gap-2">{editing ? <><button className="h-[38px] rounded-lg bg-danger-surface px-4 text-base font-semibold text-danger-emphasis leading-[22px] disabled:opacity-40" disabled={!selected.length || loading} onClick={() => { setError(""); setConfirm(true); }}><span className="inline-block w-7">해제</span></button><button className="h-[38px] rounded-lg bg-primary-400 px-4 text-base font-semibold leading-[22px] text-white" onClick={() => { setEditing(false); setSelected([]); }}><span className="inline-block w-7">완료</span></button></> : <><Link href={`${preview ? "/preview" : ""}/my/settings/notifications`} className="flex h-[38px] items-center rounded-lg bg-grayscale-50 px-4 text-base font-semibold leading-[22px] text-grayscale-800"><Image src="/icon/24dp/setting.svg" width={16} height={16} alt="" className="mr-1" /><span className="w-7">설정</span></Link><button className="h-[38px] rounded-lg bg-grayscale-50 px-4 text-base font-semibold leading-[22px] text-grayscale-800" onClick={() => setEditing(true)} disabled={!shown.length}><span className="inline-block w-7">편집</span></button></>}</div></div>
    </> : null}
    {loading && !items.length ? <p role="status" className="py-24 text-center text-grayscale-600">공고를 불러오고 있어요.</p> : loadError && !shown.length ? <p className="py-20 text-center">목록을 확인하지 못했어요.</p> : !shown.length ? <div className="relative -left-[0.5px] flex min-h-[964px] flex-col items-center justify-center text-center"><Image src="/icon/24dp/question_note.svg" width={80} height={80} alt="" /><h2 className="mt-4 w-[369px] max-w-full text-xl font-bold leading-7">아직 설정된 알림이 없어요!</h2><p className="mt-2 w-[369px] max-w-full text-base font-medium leading-[22px] text-grayscale-600">원하는 공고를 설정하고 정정, 마감, 개찰 완료 소식을<br />실시간으로 받아보세요.</p><Link href={preview ? "/preview/bids" : "/bids"} className="mt-[50px] inline-flex h-12 items-center rounded-xl bg-primary-400 px-[18px] text-base font-semibold leading-[22px] text-white"><span className="w-[115px]">입찰공고 보러가기</span></Link></div> : <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{shown.map(item => <article key={item.bidNoticeId} className={`relative rounded-[20px] border ${editing ? "border-grayscale-200/5" : "border-grayscale-200"} bg-white p-[19px]`}>
      <div className={editing ? "opacity-5" : ""}><div className="flex h-6 items-center justify-between"><span className={`rounded-md px-2 py-[3.5px] text-xs font-medium leading-[17px] ${details[item.bidNoticeId]?.bidType === "SERVICE" ? "bg-[#eeffeb] text-[#24c304]" : details[item.bidNoticeId]?.bidType === "GOODS" ? "bg-[#fff7ec] text-[#ea570b]" : "bg-primary-100 text-primary-400"}`}>{preview ? "공사" : details[item.bidNoticeId]?.bidType ? bidTypeLabels[details[item.bidNoticeId].bidType!] : "유형 미확인"}</span><span className="w-[75px] text-sm font-medium leading-5 text-grayscale-500">{formatDate(item.registeredAt)}</span></div>
      <Link href={preview ? `/preview/bids/${item.bidNoticeId}` : `/bids/${item.bidNoticeId}`} tabIndex={editing ? -1 : undefined} className="mt-[10px] block truncate text-base font-bold leading-[22px] text-[#222529]">{item.noticeName}</Link>
      <dl className="mt-5 space-y-3 rounded-2xl bg-grayscale-50 p-5 text-sm font-medium leading-5"><CardInfo label="공고번호" value={item.bidNtceNo} title={`${item.bidNtceNo}-${item.bidNtceOrd}`} underline />{details[item.bidNoticeId] && <><CardInfo label="발주기관" value={details[item.bidNoticeId].agency} /><CardInfo label="계약방법" value={details[item.bidNoticeId].contract} /></>}<CardInfo label="투찰마감" value={formatDate(item.bidCloseAt)} />{details[item.bidNoticeId] ? <CardInfo label="추정가격" value={details[item.bidNoticeId].amount} emphasis /> : <CardInfo label="개찰일" value={formatDate(item.openAt)} />}</dl></div>
      {editing && <button role="checkbox" aria-checked={selected.includes(item.bidNoticeId)} aria-label={`${item.noticeName} ${item.bidNoticeId} 선택`} className="absolute inset-0 grid place-items-center rounded-[20px]" onClick={() => toggle(item.bidNoticeId)}><span className={`grid size-10 place-items-center rounded-full ${selected.includes(item.bidNoticeId) ? "bg-primary-400 text-white" : "bg-grayscale-100 text-grayscale-300"}`}><svg viewBox="0 0 24 24" className="size-6" fill="none" aria-hidden><path d="m5 12 4.5 4.5L19 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg></span></button>}
    </article>)}</div>}
    {confirm && <ReferenceDialog variant="notice" icon="alarm_none_cancel" title="공고 알림을 해제할까요?" onClose={() => { if (!busy) setConfirm(false); }} footer={<><button className="bg-grayscale-50 text-grayscale-600" disabled={busy || !selected.length || loading} onClick={() => void remove()}><span className="relative -left-[0.5px] -top-[0.5px] inline-block min-w-[63px] whitespace-nowrap">{busy ? "해제 중…" : "해제하기"}</span></button><ActionButton disabled={busy} onClick={() => setConfirm(false)}><span className="relative -left-[0.5px] -top-[0.5px] inline-block w-[63px]">유지하기</span></ActionButton></>}>앞으로 정정, 마감, 개찰 완료 소식을 받지 않게 돼요.{error && <p className="mt-3 text-danger" role="alert">{error}</p>}</ReferenceDialog>}
    {message && <FigmaToast icon="alarm_none_cancel"><span className="w-[170px] leading-[25px]">{message}</span></FigmaToast>}
  </div>;
}
function CardInfo({ label, value, title, emphasis, underline }: { label: string; value: string; title?: string; emphasis?: boolean; underline?: boolean }) { return <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-grayscale-600">{label}</dt><dd title={title} className={`text-right font-semibold ${emphasis ? "text-primary-400" : "text-grayscale-800"} ${underline ? "underline" : ""}`}>{value}</dd></div>; }

function hasMoreSelectionHint(preview: boolean, shown: number, total: number) { return !preview && shown < total ? "현재 화면에 표시된 공고만 선택해요." : undefined; }
