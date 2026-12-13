"use client";
import { BidAlertPrompt, BidAlertSettingsDialog, BidDeadlineCountdown } from "@/components/bids/bid-alert-presentation";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { useEffect, useState, type ReactNode } from "react";
import { CheckIcon, ClipIcon, InfoIcon, ShareIcon, ShortcutIcon, DownArrowIcon, RightArrowIcon, CompanyIcon, LimitIcon } from "@/components/icons";
import { FigmaToast, PageTopButton } from "@/components/ui/figma-page";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { detailFrameState } from "@/data/reference-preview/figma-bid-detail";
import qualification from "@/data/reference-preview/figma-bid-qualification.json";
import { CorrectedBidAmounts, CorrectedBidConditions, CorrectedBidOriginal } from "./figma-corrected-bid-sections";
import { OnboardingButton } from "./figma-onboarding-ui";

const card = "rounded-[20px] bg-white p-6 shadow-[0_0_20px_rgba(0,0,0,0.02)]";
const title = "text-lg font-bold leading-[25px] text-grayscale-900";
const fileButton = "ml-1 h-8 w-[73px] shrink-0 rounded-lg border border-grayscale-200 bg-white text-sm font-medium text-grayscale-700";
const attachment = "공고문[국지도28호선 미로~하장 도로건설공사 2차분 관급자재(순환골재)].hwpx";
function Field({ label, children, blue = false, darkLabel = false }: { label: string; children: ReactNode; blue?: boolean; darkLabel?: boolean }) { return <div><dt className={`text-sm font-medium leading-5 ${darkLabel ? "text-grayscale-800" : "text-grayscale-600"}`}>{label}</dt><dd className={`mt-1 text-base font-semibold leading-[22px] ${blue ? "text-primary-400" : label.replaceAll(" ", "") === "참가마감" || label === "담당자" || label === "기준일" ? "text-grayscale-800" : "text-grayscale-900"}`}>{children}</dd></div>; }
function Section({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) { return <section className={`${card} ${label === "입찰조건 및 자격" ? "!rounded-2xl" : ""} ${className}`} aria-label={label}><h2 className={title}>{label}</h2><div className="mt-6">{children}</div></section>; }
function More({ children, open, onClick }: { children: ReactNode; open: boolean; onClick: () => void }) { return <button onClick={onClick} className="flex h-10 w-full items-center justify-center gap-1 text-sm font-medium leading-5 text-grayscale-600">{children}<DownArrowIcon className={`size-4 ${open ? "rotate-180" : ""}`} /></button>; }
function TypeBadge({ goods, service, variant = "title" }: { goods: boolean; service: boolean; variant?: "title" | "recent" | "small" }) {
  const style = {
    title: "text-sm font-semibold leading-5",
    recent: "text-sm font-medium leading-5",
    small: "h-6 text-xs font-medium leading-[17px]",
  }[variant];
  return <span className={`inline-flex items-center rounded-md px-2 py-1 ${style} ${goods ? "bg-[#fff7ec] text-[#ea570b]" : service ? "bg-[#eeffeb] text-[#24c304]" : "bg-primary-100 text-primary-400"}`}>{goods ? "물품" : service ? "용역" : "공사"}</span>;
}

export function FigmaBidDetail({ frameId = "2181:69353" }: { frameId?: string }) {
  const initial = detailFrameState(frameId);
  const [compactMoney, setCompactMoney] = useState(initial.compactMoney);
  const [moneyUnit, setMoneyUnit] = useState(["2210:20332", "2210:20628", "2210:20928", "2196:21087", "2196:21375", "2196:21663", "2191:11467", "2192:69778"].includes(frameId) ? false : frameId === "2196:17153" ? true : initial.compactMoney);
  const [expanded, setExpanded] = useState(false);
  const [itemsExpanded, setItemsExpanded] = useState(false);
  const [resultExpanded, setResultExpanded] = useState(initial.expandedResult);
  const [active, setActive] = useState(initial.active);
  const [toggle, setToggle] = useState(initial.toggle);
  const [historical, setHistorical] = useState(initial.historical);
  const [revision, setRevision] = useState(3);
  const [historicalNotice, setHistoricalNotice] = useState({ label: "2차 정정 입찰공고", date: "2026.05.22" });
  const [modal, setModal] = useState<"alert" | "history" | "attachment" | null>(initial.alertModal ? "alert" : initial.historyModal ? "history" : null);
  const [toast, setToast] = useState(initial.toast);
  useEffect(() => { if (!toast || toast === initial.toast) return; const timer = setTimeout(() => setToast(""), 4000); return () => clearTimeout(timer); }, [toast, initial.toast]);
  // 정정 물품 시안은 상단 요약만 억 단위이고 하단 금액과 품목은 선택한 단위를 따른다.
  const compactItems = initial.correctionNotice ? moneyUnit : compactMoney;
  const items = initial.goods && (
    <Section label="품목정보"><div className="rounded-xl bg-grayscale-50 py-6 text-center"><p className="text-base font-medium leading-[22px] text-grayscale-600">{initial.correctionNotice ? "품목 합계(수량*단가)" : "품목합계(수량*단가)"}</p><p className="mt-1 text-xl font-bold leading-7 text-primary-400">{compactItems ? "1.08억 원" : "108,266,400"}</p></div><dl className="mt-6 grid grid-cols-[1fr_1fr_1fr_260px] gap-4"><Field label="계약체결형태">총액계약</Field><Field label={initial.correctionNotice ? "품목 수" : "품목수"}>1</Field><Field label={initial.correctionNotice ? "수량 합계" : "수량합계"}>2</Field><Field label="단가(최소~최대)">54,133,200 ~ 54,133,200</Field></dl>{itemsExpanded && <div className="mt-6 h-[126px] overflow-auto"><table className="w-full table-fixed border-separate border-spacing-0 text-left text-sm font-semibold text-grayscale-800"><colgroup>{[60,280,60,60,140,140].map((width, i) => <col key={i} style={{width}} />)}</colgroup><thead className="h-11 text-grayscale-600"><tr>{["No.", "품목", "수량", "단위", "단가(원)", "합계(원)"].map((s,i) => <th className={`px-2 font-medium ${i>1 ? "text-right" : ""}`} key={s}>{s}</th>)}</tr></thead><tbody><tr className="h-20 rounded-lg bg-grayscale-50">{["1.", "규격서 참조", "99,999", "set", "54,133,200", "108,266,400"].map((s, i) => <td className={`px-2 ${i>1 ? "text-right" : i === 0 ? "pl-3 text-grayscale-600" : ""}`} key={i}>{s}</td>)}</tr></tbody></table></div>}<div className="-mb-2 mt-4 [&>button]:h-12"><More open={itemsExpanded} onClick={() => setItemsExpanded(!itemsExpanded)}>{itemsExpanded ? "전체 품목 리스트 접기" : "전체 품목 리스트 보기"}</More></div></Section>
  );
  const amount = compactMoney ? "10억 원" : "1,000,000,000원";
  const noticeName = !initial.result && (initial.goods || initial.service) ? "2026년 낙동강 어린이 수상안전교육장 운영․관리 용역" : "2026년 시내버스 운수업체 회계감사 및 운송원가 산정 연구용역";
  function editAlert() { setToggle(active); setModal("alert"); }
  async function share() { try { await navigator.clipboard.writeText(window.location.href); setToast("입찰공고 링크를 복사했어요!"); } catch { setToast("브라우저 주소에서 공고 링크를 복사해주세요."); } }
  return <main data-figma-screen={frameId} className="min-h-[calc(100dvh-56px)] bg-grayscale-50 px-6 pb-20 pt-[30px] text-grayscale-900">
    <div className={`relative mx-auto max-w-[1180px] ${frameId === "2220:20052" ? "translate-x-[5px] -translate-y-[3px]" : ""}`}>
      <div className={`w-full ${initial.result ? "" : "xl:w-[792px]"} ${initial.offsetMain ? "xl:-translate-x-1 xl:-translate-y-0.5" : ""}`}>
        <div className="mb-4 flex h-6 items-center justify-between text-base font-medium leading-[22px]"><div className="flex items-center gap-1"><Link href="/preview/bids" className="text-grayscale-600">입찰공고</Link><RightArrowIcon className="size-4 text-grayscale-600" />{frameId === "2196:21663" && <span className="font-bold text-grayscale-800">공고상세</span>}<span className="font-bold text-grayscale-800">입찰공고 상세</span></div><div className="flex h-6 w-[118px] rounded bg-grayscale-100 p-0.5 text-sm leading-5">{[false, true].map(won => <button key={String(won)} aria-pressed={moneyUnit === won} className={`flex-1 rounded-sm ${moneyUnit === won ? "bg-white text-grayscale-800" : "text-grayscale-600"}`} onClick={() => { setCompactMoney(won); setMoneyUnit(won); }}>{won ? "원" : "숫자"}</button>)}</div></div>
        <div className="space-y-4">
          <section className={`${card} relative h-[148px]`} aria-label="공고 제목"><p className="pr-14 text-sm font-semibold leading-5 text-primary-400">R25BK01252718-000</p><h1 className="mt-2 pr-12 text-xl font-bold leading-7">{noticeName}</h1><div className="mt-4 flex gap-2"><TypeBadge goods={initial.goods} service={initial.service} />{initial.corrected && <span className="rounded-md bg-[#fff7ec] px-2 py-1 text-sm font-semibold leading-5 text-[#e89300]">3차 정정</span>}</div><div className="absolute right-6 top-6 flex gap-2 text-grayscale-600"><a href="https://www.g2b.go.kr" target="_blank" rel="noreferrer" aria-label="나라장터 원문 열기"><ShortcutIcon className="size-6" /></a><button aria-label="공고 공유하기" onClick={share}><ShareIcon className="size-6" /></button></div></section>
          {initial.result && <ResultCard expanded={resultExpanded} onExpand={() => setResultExpanded(!resultExpanded)} />}
          {initial.corrected && <section className={card}><div className="flex h-8 items-center justify-between"><p className="text-lg font-semibold leading-[25px]"><strong className="font-bold">이 입찰공고,</strong> <span className="font-bold text-primary-400">3번</span>이나 바뀌었어요!</p><button className="flex h-8 items-center gap-1 px-3 text-sm font-medium leading-5 text-grayscale-600" onClick={() => historical ? setHistorical(false) : setModal("history")}>{historical ? "최근 입찰공고 보기" : initial.historyModal ? "이전 공고 확인하기" : "이전 입찰공고 확인하기"}<RightArrowIcon className="size-4" /></button></div>{historical && <div className="mt-2.5 flex h-12 items-center gap-2.5 rounded-lg bg-[#fff9ef] px-3 text-sm font-semibold text-grayscale-800"><Image unoptimized loading="eager" src="/icon/24dp/warning.svg" alt="" width={24} height={24} />현재 {historicalNotice.label}({historicalNotice.date} 변경) 내용을 보고 있어요!</div>}</section>}
          <Section label={frameId === "2210:20332" ? "기본 정보" : "기본정보"}><dl className="grid grid-cols-3 gap-x-4 gap-y-4">{[["공고일", "2026.05.26 10:00"], ["입찰마감", "2026.06.01 10:00"], ["참가마감", "-"], ["개찰일시", "2026.06.01 10:00"], ["현장설명일", "-"], ["협정마감일", "-"]].map(([l, v]) => <Field label={["2208:20632", "2201:18876"].includes(frameId) ? ({ "입찰마감": "입찰 마감", "참가마감": "참가 마감", "개찰일시": "개찰 일시", "협정마감일": "협정 마감일" } as Record<string, string>)[l] ?? l : l} key={l}>{v}</Field>)}</dl><a href="https://www.g2b.go.kr" target="_blank" rel="noreferrer" className="mt-6 flex h-[54px] items-center gap-1 rounded-lg bg-grayscale-50 px-4"><CompanyIcon className="size-5 text-grayscale-600" /><span className="text-base font-semibold">나라장터</span><span className="text-sm font-medium text-grayscale-600">(국가종합전자조달시스템)</span></a></Section>
          <div className="grid grid-cols-3 gap-4">{["기초금액", "추정가격", "배정예산"].map((label, i) => <section className={`${card} h-[125px]`} key={label}><h2 className={title}>{label}</h2><p className={`mt-6 whitespace-nowrap text-xl font-bold leading-7 ${i === 0 ? "text-primary-400" : ""}`}>{amount}</p></section>)}</div>
          <Section label="예가정보"><dl className="grid grid-cols-3 gap-4"><Field label="낙찰하한률">89.745%</Field><Field label="예가결정방법">복수예가 (15개중 2개)</Field><Field label="순공사비">-</Field></dl></Section>
          {!initial.correctionNotice && items}
          <Section label="입찰조건 및 자격"><div className="space-y-4"><dl className="grid grid-cols-2 gap-4 p-4"><Field label="업종" blue><strong className="font-bold">학술 ∙ 연구용역</strong></Field><Field label="지역" darkLabel={["2201:18876", "2210:20332", "2208:20632", "2210:20928"].includes(frameId)}><strong className="font-bold">부산광역시</strong> <span className="ml-1 rounded bg-primary-100 px-1 text-xs font-medium text-primary-400">지역제한</span></Field></dl><dl className="grid grid-cols-2 gap-x-4 gap-y-4 p-4"><Field label="입찰방식"><strong className="font-bold">전자입찰</strong></Field><Field label="계약방식"><strong className="font-bold">수의계약</strong></Field><Field label="결정방법"><strong className="font-bold">소액수의견적</strong> <span className="text-sm font-medium text-grayscale-600">(2인 이상 견적 제출)</span></Field><Field label="업종제한"><strong className="font-bold">{["2205:19427", "2220:18627"].includes(frameId) ? "제한 적용" : "제한적용"}</strong></Field></dl><div className="rounded-xl bg-grayscale-50 p-4"><p className="text-sm font-semibold leading-5 text-grayscale-600">세부자격 및 제한조건</p><div className="mt-4 flex flex-wrap gap-2">{[["현장설명", "불필요"], ["PQ심사", "비대상"], ["상세입찰", "비대상"], ["실적경쟁", "비대상"], ["상호시장진출", "해당없음"]].map(([l, v], i) => <span key={l} style={{ width: (initial.compactConditions ? [110, 105, 110, 110, 146] : [114, 109, 114, 114, 150])[i] }} className={`inline-flex items-center justify-center rounded-lg border border-grayscale-200 bg-white text-sm leading-5 ${initial.compactConditions ? "h-[29px] font-semibold" : "h-8 font-medium"}`}><span className="mr-1 text-grayscale-600">{l}</span><span className="font-semibold text-grayscale-800">{v}</span></span>)}</div></div></div></Section>
          {initial.correctionNotice && (
            <>
              <CorrectedBidAmounts compactMoney={moneyUnit} />
              {items}
              <CorrectedBidConditions />
            </>
          )}
          <Section label="발주기관"><dl className="grid grid-cols-2 gap-4"><Field label="기관명">한국어촌어항공단</Field><Field label="담당부서">-</Field></dl><dl className="mt-4 grid grid-cols-3 gap-4"><Field label="담당자">조용희</Field><Field label="연락처">02-609-80733</Field><Field label="이메일">cyh@fipa.or.kr</Field></dl></Section>
          {initial.correctionNotice && <Section label="자격사항"><div className="rounded-xl bg-grayscale-50 p-4"><p className={`overflow-hidden whitespace-pre-line text-sm font-medium leading-5 text-grayscale-800 ${expanded ? "h-[380px]" : "line-clamp-6 h-[120px]"}`}>{qualification}</p><div className="[&>button]:h-8"><More open={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "접기" : "더보기"}</More></div></div></Section>}
          <section className={card} aria-label="첨부파일">
            <h2 className="flex items-center gap-2 text-lg font-bold leading-[25px] text-[#343A40]">
              첨부파일
              <span className="inline-flex size-6 items-center justify-center">
                <span className="flex size-5 items-center justify-center rounded-md bg-grayscale-50 text-sm font-medium leading-5 text-grayscale-700">3</span>
              </span>
            </h2>
            <div className="mt-6 space-y-[10px]">
              {[0, 1, 2].map(i => (
                <div key={i} className="flex h-16 items-center gap-1 rounded-lg bg-grayscale-50 px-4">
                  <ClipIcon className="size-5 shrink-0 text-grayscale-600" />
                  <span className="min-w-0 flex-1 truncate text-base font-medium leading-[22px] text-[#343A40]">{attachment}</span>
                  {!initial.correctionNotice && <button className={fileButton} onClick={() => setModal("attachment")}>미리보기</button>}
                  <button className={fileButton} onClick={() => setToast("실제 공고 파일은 API 연결 화면에서 다운로드할 수 있어요.")}>다운로드</button>
                </div>
              ))}
            </div>
          </section>
          {initial.correctionNotice && <CorrectedBidOriginal />}
          <Section label={initial.correctionNotice ? "같은 업종 최근공고" : "같은업종 최근공고"}>
            <div className="grid grid-cols-3 gap-[10px]">
              {[0, 1, 2].map(i => (
                <Link key={i} href="/preview/bids/1001" className="rounded-xl bg-grayscale-50 p-4">
                  <div className={`flex items-start gap-2 ${initial.goods ? "flex-col-reverse" : "flex-col"}`}>
                    <TypeBadge goods={initial.goods} service={initial.service} variant={initial.correctionNotice ? "small" : "recent"} />
                    <h3 className="text-base font-bold leading-[22px] text-[#343A40]">동해 북평성당 보수공사</h3>
                  </div>
                  <p className="mt-2.5 flex items-center gap-1 text-sm font-medium leading-5 text-grayscale-600"><CompanyIcon className="size-4" />강원특별자치도 동해시</p>
                  <p className="mt-1 flex items-center gap-1 text-sm font-medium leading-5 text-grayscale-600"><LimitIcon aria-hidden className="size-4" />{initial.correctionNotice ? "2026-06-04" : "2026.06.04"}</p>
                  <p className="mt-4 text-sm font-medium leading-5"><span className="mr-1 text-grayscale-600">추정가격</span><span className="font-semibold text-grayscale-700">1.2억원</span></p>
                </Link>
              ))}
            </div>
          </Section>
          <Section label={initial.correctionNotice ? "데이터 수집 안내" : "데이터 수집안내"}><dl className="grid grid-cols-3 gap-4"><Field label="기준일">2026.05.28</Field><Field label="수집일">2026.05.28 19:24</Field><Field label="참조번호">원본공고</Field></dl></Section>
        </div>
      </div>
      {!initial.result && <aside className={`${card} mt-4 w-full xl:absolute xl:right-0 xl:top-10 xl:mt-0 xl:w-[372px]`} aria-label="공고 알림"><BidAlertPrompt signedOut={initial.signedOut} active={active} countdown={<BidDeadlineCountdown seconds={3 * 86400 + 17 * 3600 + 5 * 60 + 43} />}>{initial.signedOut ? <Link href="/preview/auth/signup" className="mt-[10px] flex h-16 items-center justify-center rounded-2xl bg-primary-400 text-lg font-bold leading-[25px] text-white">로그인하고 알림 받기</Link> : <button onClick={editAlert} className={`mt-[10px] flex h-16 w-full items-center justify-center gap-2 rounded-2xl text-lg font-bold leading-[25px] ${active ? "bg-primary-100 text-primary-400" : "bg-primary-400 text-white"}`}>{active ? <><CheckIcon className="size-6" />알림 받는 중</> : "입찰공고 알림 받기"}</button>}</BidAlertPrompt></aside>}
    </div>
    {modal === "alert" && <BidAlertSettingsDialog offsetY={initial.releasing ? -14 : 0} value={toggle} active={active} unchanged={toggle === active} onChange={setToggle} onClose={() => setModal(null)} onSave={() => { setActive(toggle); setToast(toggle ? "공고 알림을 설정했어요!" : "공고 알림을 해제했어요!"); setModal(null); }} />}
    {modal === "history" && <ReferenceDialog variant="form" footerGap={48} title={"변경되기 전,\n입찰공고들을 모아뒀어요!"} onClose={() => setModal(null)} footer={<><OnboardingButton secondary onClick={() => setModal(null)}>닫기</OnboardingButton><OnboardingButton disabled={revision === 3} onClick={() => { setHistorical(revision < 3); setHistoricalNotice({ label: revision ? `${revision}차 정정 입찰공고` : "최초 입찰공고", date: `2026.05.${[21, 22, 24, 27][revision]}` }); setModal(null); }}>입찰공고 확인하기</OnboardingButton></>}><fieldset className="h-[260px] space-y-2 overflow-y-auto [scrollbar-width:none] rounded-2xl bg-grayscale-50 p-4" aria-label="정정 이력">{[3, 2, 1, 0].map((value, i) => <label key={value} className="flex h-14 cursor-pointer items-center gap-2 rounded-lg bg-white px-4 text-base font-medium leading-[22px] text-grayscale-900"><span className="relative size-6 shrink-0"><input type="radio" name="revision" checked={revision === value} onChange={() => setRevision(value)} className="peer absolute inset-0 cursor-pointer opacity-0" /><Image unoptimized loading="eager" src={`/icon/24dp/check_circle${revision === value ? "" : "_unselected"}.svg`} alt="" width={24} height={24} className="pointer-events-none rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-primary-400" /></span><span className="font-semibold">{value ? `${value}차 정정 입찰공고` : "최초 입찰공고"}</span><span className="ml-auto text-sm">2026.05.{[27, 24, 22, 21][i]}</span></label>)}</fieldset></ReferenceDialog>}
    {modal === "attachment" && <ReferenceDialog title="공고문 미리보기" onClose={() => setModal(null)}><p>이 화면의 첨부파일은 Figma 표시용 예시입니다. 실제 공고 파일은 API 연결 화면에서 확인할 수 있어요.</p><Link href="/bids" className="mt-4 block text-primary-400">실제 입찰공고 열기 ›</Link></ReferenceDialog>}
    {toast && <FigmaToast icon={toast.includes("해제") ? "alarm_none_cancel" : "alarm_color"}>{toast}</FigmaToast>}<PageTopButton />
  </main>;
}
function ResultCard({ expanded, onExpand }: { expanded: boolean; onExpand: () => void }) {
  return <Section label="낙찰결과"><div className="grid h-[328px] grid-cols-[420px_1fr] gap-6"><div className="flex items-end justify-center gap-2 pb-8">{[{rank:2,name:"(주)부강텍",icon:"silver_trophy",height:108},{rank:1,name:"(주)성보계전",icon:"gold_trophy",height:164},{rank:3,name:"(주)파인엠이에스",icon:"bronze_trophy",height:56}].map(item => <div key={item.rank} className="w-[90px] text-center"><Image unoptimized loading="eager" src={`/icon/24dp/${item.icon}.svg`} width={32} height={32} alt="" className="mx-auto" /><p className={`mt-2 truncate text-sm leading-5 ${item.rank === 3 ? "h-[23px]" : ""} ${item.rank === 1 ? "font-bold text-grayscale-900" : "font-medium text-grayscale-600"}`}>{item.name}</p>{item.rank === 1 && <p className="mt-1.5 text-xs font-medium leading-[17px] text-primary-400">낙찰</p>}<div style={{height:item.height}} className={`mt-4 flex items-end justify-center rounded-lg ${item.rank===1 ? "pb-10" : "pb-4"} ${item.rank===1 ? "text-base font-bold leading-[22px]" : "text-sm font-semibold leading-5"} ${item.rank===1 ? "bg-primary-400 text-white" : item.rank===2 ? "bg-primary-100 text-primary-400" : "bg-grayscale-50 text-grayscale-800"}`}>{item.rank}순위</div></div>)}</div><div><p className="text-base font-bold leading-[22px]">이번 입찰의 1순위 낙찰금액은<br /><strong className="font-bold text-primary-400"><span>165,000,000</span><span className="ml-0.5">억 원</span></strong>이에요!</p><dl className="mt-6 grid grid-cols-3 gap-4 rounded-xl bg-grayscale-50 p-6"><Field label="개찰금액(1위)" blue>165,000,000원</Field><Field label="낙찰률">90.04%</Field><Field label="개찰일">2026.05.29</Field></dl><dl className="mt-2 grid grid-cols-3 gap-4 rounded-xl bg-grayscale-50 p-6"><Field label="업체명">(주)성보계전</Field><Field label="대표자명">황은주</Field><Field label="사업자등록번호">591-81-00747</Field><Field label="주소">부산광역시 강서구</Field><Field label="연락처">051-523-2255</Field></dl></div></div>{expanded && <div className="mt-6 h-[396px]"><p className="mb-3 flex items-center justify-end gap-1 pr-2 text-sm font-semibold leading-5 text-grayscale-500"><InfoIcon className="size-4" />참여업체 중 상위 5곳만 모아봤어요!</p><table className="w-full table-fixed border-separate border-spacing-0 text-left text-sm font-semibold text-grayscale-800"><colgroup>{[80,320,146.4,146.4,146.4,146.4,146.4].map((w,i)=><col key={i} style={{width:w}} />)}</colgroup><thead className="h-11 text-grayscale-600"><tr>{["순위","업체명","대표자명","입찰일","입찰률","입찰금액","실격사유"].map(s=><th className={`px-2 font-medium ${s!=="순위" && s!=="업체명" ? "text-right" : ""}`} key={s}>{s}</th>)}</tr></thead><tbody>{["부강텍","파인엠이에스","영푸드","파인엠이에스"].map((s,i)=><tr className={`h-20 [&>td:first-child]:rounded-l-lg [&>td:last-child]:rounded-r-lg ${i%2===0 ? "[&>td]:bg-grayscale-50" : ""}`} key={i}><td className="px-3 text-grayscale-600">{i+2}위</td><td className="px-2 font-semibold">{s}</td><td className="px-2 text-right">{["이재원","서길원","김영찬","유현규"][i]}</td><td className="px-2 text-right">2026.05.{[29,28,27,28][i]}</td><td className="px-2"><span className="flex justify-end"><span>88.21</span><span>%</span></span></td><td className="px-2"><span className="flex justify-end"><span>108,266,400</span><span>원</span></span></td><td className="px-2 text-right font-semibold">정상</td></tr>)}</tbody></table></div>}<div className="mt-6 [&>button]:h-8"><More open={expanded} onClick={onExpand}>{expanded ? "모든 참여업체 순위 접기" : "모든 참여업체 순위 보기"}</More></div></Section>;
}
