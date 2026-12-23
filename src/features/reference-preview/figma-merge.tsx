"use client";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { CheckIcon, DownArrowIcon, InfoIcon, StrokeRightArrowIcon } from "@/components/icons";
import { useEffect, useState } from "react";
import { MyPageShell } from "@/components/my-page-shell";
import { FigmaPageHeading, FigmaToast } from "@/components/ui/figma-page";
import { Pagination } from "@/components/ui/pagination";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { FigmaPermissions, type FigmaRole } from "./figma-permissions";
import { OnboardingButton, SelectChoice, InfoGrid, onboardingInput } from "./figma-onboarding-ui";

type MergeStage = "request" | "pending" | "rejected" | "empty" | "review";
type Decision = "pending" | "approved" | "rejected";
type MemberReview =
  | { decision: "pending" | "rejected" }
  | { decision: "approved"; representative: true; position: ""; role: "ADMIN" }
  | { decision: "approved"; representative: false; position: string; role: FigmaRole };
type MergeMember = {
  name: string;
  email: string;
  sourcePosition: string;
  review: MemberReview;
};
const roleLabel: Record<FigmaRole, string> = { ADMIN: "관리자", AGENT: "대리인", VIEWER: "뷰어" };
const previewMembers = [
  { name: "김용찬", email: "finemes09@gmail.com", sourcePosition: "대표" },
  { name: "김인중", email: "injoong928@gmail.com", sourcePosition: "사원" },
  { name: "이혜원", email: "staff@example.invalid", sourcePosition: "사원" },
  { name: "홍지훈", email: "worker@example.invalid", sourcePosition: "사원" },
];
function initialReview(sourcePosition: string, decision: Decision): MemberReview {
  if (decision !== "approved") return { decision };
  return sourcePosition === "대표"
    ? { decision, representative: true, position: "", role: "ADMIN" }
    : { decision, representative: false, position: sourcePosition, role: "VIEWER" };
}

const outgoing = ["3042:58164", "3043:58792", "3043:58978", "3046:53262", "3298:52565", "3043:58602"];
const companyFrames = ["3070:62541", "3075:59221", "3075:66454"];
const finalFrames = ["3076:66722", "3077:127263", "3077:127492", "3077:127721", "3077:127950", "3137:60152"];
export function FigmaMerge({ frameId = "3042:58164" }: { frameId?: string }) {
  const [stage, setStage] = useState<MergeStage>(["3175:52303", "4085:68709"].includes(frameId) ? "empty" : ["3043:58978", "3046:53262"].includes(frameId) ? "pending" : frameId === "3298:52565" ? "rejected" : outgoing.includes(frameId) ? "request" : "review");
  const [tab, setTab] = useState(companyFrames.includes(frameId) ? 1 : finalFrames.includes(frameId) ? 2 : 0);
  const [message, setMessage] = useState(frameId === "3043:58792" || stage === "pending" || stage === "rejected" ? "왜 인증이 안되어있나요??" : "");
  const [members, setMembers] = useState<MergeMember[]>(() => {
    const rejected = ["3068:61910", "3077:127721", "3077:127950", "3137:60152"].includes(frameId);
    const partial = ["3068:62211", "3077:127263", "3077:127492"].includes(frameId);
    const approved = ["3068:61189", ...companyFrames, ...finalFrames].includes(frameId);
    return previewMembers.slice(0, frameId === "3068:61189" ? 4 : 2).map((member, i) => ({
      ...member,
      review: initialReview(member.sourcePosition,
        rejected || (partial && i === 1) ? "rejected" : approved || partial ? "approved" : "pending"),
    }));
  });
  const [companyDecision, setCompanyDecision] = useState<Decision>(["3075:66454", "3077:127263"].includes(frameId) ? "rejected" : frameId === "3075:59221" || finalFrames.includes(frameId) ? "approved" : "pending");
  const [memberDialog, setMemberDialog] = useState<number | null>(["3066:56069", "3072:57004"].includes(frameId) ? 0 : null);
  const [representative, setRepresentative] = useState<boolean | null>(frameId !== "3072:57004");
  const [position, setPosition] = useState("");
  const [role, setRole] = useState<FigmaRole>(frameId === "3072:57004" ? "VIEWER" : "ADMIN");
  const [reject, setReject] = useState(["3077:127950", "3137:60152"].includes(frameId));
  const [reasonEdited, setReasonEdited] = useState(false);
  const [reason, setReason] = useState(frameId === "3137:60152" ? "착각하고 통합 요청하신듯" : "");
  const [toast, setToast] = useState(stage === "pending" ? "관리자에게 통합 요청을 보냈어요!" : frameId === "4085:68709" ? "통합 요청을 거절했어요!" : "");
  const [page, setPage] = useState(1);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 5000); return () => clearTimeout(t); }, [toast]);
  const unverifiedTargetFrame = ["3043:58602", "3046:53262"].includes(frameId);
  const showVerifiedTarget = stage === "request" && !unverifiedTargetFrame;
  const allReviewed = members.every(member => member.review.decision !== "pending");
  const ready = allReviewed && companyDecision !== "pending";
  const completed = [allReviewed, companyDecision !== "pending", ready && tab === 2];
  const choosingPosition = representative === false && !position;
  const approvedNames = members.flatMap(({ name, review }) => review.decision === "approved"
    ? [`${name}(${review.representative ? "대표" : review.position})`]
    : []);
  const selectedMember = memberDialog === null ? null : members[memberDialog];
  function sendOrCancel() {
    if (stage === "pending") {
      setStage("request");
      setMessage("");
      setToast("");
    } else {
      setStage("pending");
      setToast("관리자에게 통합 요청을 보냈어요!");
    }
  }

  function editMember(index: number) {
    const { review, sourcePosition } = members[index];
    const sourceRepresentative = sourcePosition === "대표";
    setRepresentative(review.decision === "approved" ? review.representative : sourceRepresentative ? null : false);
    setRole(review.decision === "approved" ? review.role : "VIEWER");
    setPosition(review.decision === "approved" ? review.position : sourceRepresentative ? "" : sourcePosition);
    setMemberDialog(index);
  }

  function decide(decision: "approved" | "rejected") {
    if (choosingPosition || (decision === "approved" && representative === null)) return;
    const review: MemberReview = decision === "rejected"
      ? { decision }
      : representative
        ? { decision, representative: true, position: "", role: "ADMIN" }
        : { decision, representative: false, position, role };
    setMembers(current => current.map((member, index) => index === memberDialog ? { ...member, review } : member));
    setMemberDialog(null);
  }
  return <div data-figma-screen={frameId} className="min-h-[calc(100dvh-56px)] [&_header_h1]:text-[#212529]"><MyPageShell current="merge" preview>
    {stage === "empty" ? <div className="absolute left-1/2 top-[466px] w-[369px] -translate-x-1/2 text-center"><Image unoptimized loading="eager" src="/icon/figma/no-result.png" width={80} height={80} alt="" className="mx-auto" /><h1 className="mt-4 text-xl font-bold leading-7">아직 들어온 통합 요청이 없어요!</h1><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">다른 회사에서 통합을 요청하면<br />이곳에서 바로 확인하고 검토할 수 있어요.</p></div> : stage !== "review" ? <><div className="relative"><FigmaPageHeading title={stage === "pending" ? "관리자가 확인을 기다리고 있어요!" : stage === "rejected" ? "관리자가 통합 요청을 거절했어요!" : "기존 팀원과 실적 정보 통합을 요청할까요?"} description={stage === "pending" ? "(주)파인엠이에스 관리자가 확인한 뒤 통합 처리가 완료돼요." : stage === "rejected" ? "(주)파인엠이에스 관리자가 통합 요청을 거절했어요!" : "관리자 승인 후 기존 팀원과 실적 정보가 하나로 통합돼요."} />{stage !== "request" && <span className={`absolute right-2 top-[14px] rounded-md px-[10px] py-[5px] text-base leading-[22px] font-semibold ${stage === "pending" ? "bg-[#fff9ef] text-[#e89300]" : "bg-[#fef3f3] text-[#ee2f3f]"}`}>{stage === "pending" ? "검토 중" : "거절"}</span>}</div><div className="mt-8 grid h-[126px] grid-cols-3 items-center rounded-2xl bg-grayscale-50 px-6 pb-2 text-grayscale-800"><div className="mx-auto flex w-[164px] flex-col items-start"><span className="inline-flex h-7 items-center rounded-md bg-grayscale-50 px-2 text-sm font-semibold leading-5 text-grayscale-700">미인증 회사</span><p className="relative top-px mt-2 text-2xl font-bold leading-[34px]">(주)파인엠이에스</p></div><StrokeRightArrowIcon className="mx-auto size-10 text-primary-400" /><div className="mx-auto flex w-[164px] flex-col items-start"><span className={`inline-flex h-7 items-center rounded-md px-2 text-sm font-semibold leading-5 ${showVerifiedTarget ? "bg-primary-50 text-primary-400" : "bg-grayscale-50 text-grayscale-700"}`}>{showVerifiedTarget ? "새 인증 회사" : "미인증 회사"}</span><p className="relative top-px mt-2 text-2xl font-bold leading-[34px]">(주)파인엠이에스</p></div></div>{stage === "request" ? <textarea aria-label="관리자에게 전달할 통합 메시지" maxLength={1000} className="mt-4 block h-[150px] w-full resize-none rounded-xl border border-grayscale-200 p-3 text-base font-medium leading-[22px] text-grayscale-700 outline-none placeholder:text-grayscale-500" placeholder="관리자에게 확인이 필요한 내용이나 전할 말이 있다면 적어주세요.(선택)" value={message} onChange={e => setMessage(e.target.value)} /> : <div className={`mt-4 rounded-2xl ${stage === "rejected" ? "bg-[#fff3f4] p-6" : "border border-grayscale-200 p-[23px]"}`}><p className={`flex items-center gap-1 text-sm leading-5 ${stage === "rejected" ? "font-semibold text-[#e65555]" : "font-medium text-grayscale-600"}`}>{stage === "rejected" ? <><InfoIcon className="size-5" />거절 사유</> : "전달메시지"}</p><p className={`font-medium ${stage === "rejected" ? "mt-4 text-sm leading-5 text-grayscale-700" : "mt-5 text-base leading-[22px] text-grayscale-700"}`}>{stage === "rejected" ? "회사를 잘못 신청 하시는것같습니다." : message}</p></div>}<div className="mt-6 flex items-center justify-between"><p className={`flex items-center gap-2 text-lg font-medium leading-[25px] text-grayscale-600 ${unverifiedTargetFrame ? "invisible" : ""}`}>궁금한점이 있나요?<Link href="/preview/qna" className="font-semibold text-grayscale-700 underline">메이트에 문의하기</Link></p>
      {stage === "rejected" ? (
        <Link href="/preview/frames/3162-52186" className="grid h-12 min-w-[180px] place-items-center rounded-xl bg-grayscale-50 px-5 text-lg font-bold leading-[25px] text-grayscale-600">다른 회사 찾기</Link>
      ) : (
        <button type="button" className={`h-12 min-w-[180px] rounded-xl px-5 text-lg font-bold leading-[25px] ${stage === "request" ? "bg-primary-400 text-white" : "bg-grayscale-50 text-grayscale-600"}`} onClick={sendOrCancel}>
          {stage === "request" ? "통합 요청하기" : "요청 취소하기"}
        </button>
      )}
    </div></> : <><FigmaPageHeading title="들어온 통합 요청을 검토해 주세요!" description="탭별 정보를 확인하고 승인하면 하나의 회사로 통합해요." /><div className="mt-8 flex gap-2">
      {["기존 팀원", "회사 정보", "회사 통합"].map((label, i) => (
        <button key={label} onClick={() => setTab(i)} aria-current={tab === i ? "step" : undefined}
          className={`flex h-12 ${completed[i] ? "w-[228px]" : "w-[135px]"} items-center gap-2 whitespace-nowrap rounded-xl px-[18px] text-lg font-bold leading-[25px] ${tab === i ? "bg-[#343a40] text-white" : "bg-grayscale-50 text-grayscale-700"} ${i === 2 && tab !== 2 ? "opacity-40" : ""}`}>{i === 0 ? <Image unoptimized loading="eager" src="/icon/figma/society.png" width={24} height={24} alt="" /> : i === 1 ? <Image unoptimized loading="eager" src="/icon/24dp/company.svg" width={24} height={24} alt="" /> : <Image unoptimized loading="eager" src={`/icon/figma/flag-${tab === 2 ? "active" : "idle"}.png`} width={24} height={24} alt="" />}{label}
          {completed[i] && <span className="ml-auto flex h-7 w-[85px] shrink-0 items-center gap-1 px-2 text-sm font-semibold text-primary-300"><CheckIcon className="size-4" />검토완료</span>}
        </button>
      ))}
    </div>
      {tab === 0 ? <><table className="mt-6 w-full table-fixed border-separate border-spacing-0 text-left text-base font-medium text-grayscale-700 leading-[22px]"><colgroup>{[120, 160, 280, 160, 160, 300].map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup><thead><tr className="h-[46px] text-grayscale-600">{["상태", "이름", "이메일", "기존 직급", "부여할 권한", "작업"].map((label, i) => <th key={label} className={`${i === 1 || i === 5 ? "px-4" : "px-1.5"} font-semibold ${i >= 3 ? "text-right" : ""}`}>{label}</th>)}</tr></thead><tbody>{members.map(({ name, email, sourcePosition, review }, i) => <tr className={`h-[60px] [&>td:first-child]:rounded-l-lg [&>td:last-child]:rounded-r-lg ${i % 2 === 0 ? "[&>td]:bg-grayscale-50" : ""}`} key={i}><td className="rounded-l-lg px-1.5"><span className={`inline-flex h-7 w-16 items-center justify-center rounded-md text-sm font-semibold ${review.decision === "approved" ? "bg-primary-50 text-primary-400" : review.decision === "rejected" ? "bg-[#fef3f3] text-[#ee2f3f]" : "bg-grayscale-50"}`}>{review.decision === "approved" ? "승인" : review.decision === "rejected" ? "거절" : "대기"}</span></td><td className="px-4">{name}</td><td className="px-1.5">{email}</td><td className="px-1.5 text-right">{sourcePosition}</td><td className="px-1.5 text-right">{review.decision === "approved" ? review.representative ? "대표자 · 관리자" : `${review.position} · ${roleLabel[review.role]}` : review.decision === "rejected" ? "권한 미부여" : "직급·권한 설정 필요"}</td><td className="rounded-r-lg px-4 text-right"><button className={`h-[38px] w-[74px] rounded-lg font-semibold ${review.decision === "pending" ? "bg-primary-400 text-white" : "bg-primary-50 text-primary-400"}`} onClick={() => editMember(i)}>{review.decision === "pending" ? "검토" : "수정"}</button></td></tr>)}</tbody></table>{allReviewed && <NextBanner title="팀원 검토가 끝났어요!" description="다음으로 이동해 회사 정보를 검토해보세요." button="다음으로 이동하기" onClick={() => setTab(1)} />}{frameId !== "3068:61910" && !(frameId === "3066:56069" && memberDialog !== null) && <Pagination className="absolute bottom-[30px] left-1/2 -translate-x-1/2" page={page} onPageChange={setPage} totalPages={999} />}</> : tab === 1 ? <><div className="mt-6 flex h-7 items-center justify-between"><h2 className="text-lg font-semibold leading-[25px] text-grayscale-700">회사 정보 요약</h2><span className={`rounded-md px-2 py-1 text-sm font-semibold ${companyDecision === "approved" ? "bg-primary-50 text-primary-400" : "bg-grayscale-50 text-grayscale-700"}`}>{companyDecision === "pending" ? "검토대기" : companyDecision === "approved" ? "가져오기 선택됨" : "가져오지 않기"}</span></div><div className="mt-4 grid grid-cols-4 gap-2">{[["확인업종", "2", "개 업종 등록됨"], ["시공능력", "2", "건 보유 중"], ["공공인증", "1", "건 확인완료"], ["공고선호", "설정됨", ""]].map(([label, value, unit]) => <div className="rounded-xl bg-grayscale-50 p-4" key={label}><p className="text-base font-semibold leading-[22px] text-grayscale-600">{label}</p><p className="mt-5"><strong className="text-[26px] font-bold leading-9 text-grayscale-800">{value}</strong><span className="ml-1 text-sm font-medium text-grayscale-600">{unit}</span></p></div>)}</div><div className="mt-6 flex justify-end gap-2">{companyDecision === "pending" ? <><button className="h-12 w-[180px] whitespace-nowrap rounded-xl bg-grayscale-50 px-0 text-lg font-bold leading-[25px] text-grayscale-600" onClick={() => setCompanyDecision("rejected")}>가져오지 않기</button><button className="h-12 w-[180px] whitespace-nowrap rounded-xl bg-primary-400 px-0 text-lg font-bold leading-[25px] text-white" onClick={() => setCompanyDecision("approved")}>인증 회사로 가져오기</button></> : <button className="h-12 w-[180px] whitespace-nowrap rounded-xl bg-grayscale-50 px-0 text-lg font-bold leading-[25px] text-grayscale-600" onClick={() => setCompanyDecision("pending")}>결정 변경하기</button>}</div>{companyDecision !== "pending" && <NextBanner title="회사 정보 검토가 끝났어요!" description="마지막 단계로 이동하여 통합을 최종 마무리해 주세요." button="마지막 단계로 이동하기" onClick={() => setTab(2)} />}</> : <div className="mx-auto mt-[137px] max-w-[540px] text-center text-grayscale-800"><Image unoptimized loading="eager" src="/icon/24dp/check_circle.svg" width={80} height={80} alt="" className="mx-auto" /><h2 className="mt-4 text-xl font-bold leading-7">{ready ? "검토가 완료되었어요. 하나로 통합할까요?" : "통합 전 검토 결과를 확인해 주세요."}</h2><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">팀원 권한 설정과 회사 정보 검토 결과가 적용돼요!</p><dl className="mt-6 space-y-4 rounded-xl bg-grayscale-50 p-4 text-left">{[["회사명", "파인엠이에스A"], ["함께할 팀원", approvedNames.join(", ") || "함께할 팀원 없음"], [["3137:60152", "3077:127950"].includes(frameId) ? "가져올 회사정보" : "가져올 회사 정보", companyDecision === "pending" ? "회사 정보 검토 대기" : companyDecision === "rejected" ? "가져올 회사정보 없음" : "업종2개, 시공능력 2건, 공공인증 1건, 공고선호 있음"]].map(([label, value]) => <div className="flex items-center justify-between gap-4" key={label}><dt className="shrink-0 text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="text-base font-semibold leading-[22px]">{value}</dd></div>)}</dl><button disabled={!ready} className="mt-[50px] h-12 w-full rounded-xl bg-primary-400 text-base font-semibold text-white disabled:bg-[#adcdfb]" onClick={() => { setStage("empty"); setToast("회사 통합을 완료했어요!"); }}>{frameId === "3077:127950" ? "검토 결과대로 최종 합치기" : "검토 결과대로 통합하기"}</button><button className="mt-2 h-12 w-full text-base font-semibold text-grayscale-600 underline" onClick={() => setReject(true)}>{["3137:60152", "3077:127950"].includes(frameId) ? "통합요청 거절하기" : "통합 요청 거절하기"}</button></div>}
    </>}
  </MyPageShell>
  {selectedMember && <ReferenceDialog variant="form" wide panelClassName="shadow-[0_0_20px_rgba(255,255,255,0.8)]" title={`${selectedMember.name} 님의\n권한을 설정해주세요!`} onClose={() => setMemberDialog(null)} footer={<><button type="button" className="bg-[#ffebee] text-[#ee2f3f] disabled:opacity-40" disabled={choosingPosition} onClick={() => decide("rejected")}>거절하기</button><OnboardingButton disabled={representative === null || choosingPosition} onClick={() => decide("approved")}>승인하기</OnboardingButton></>}><div className="h-[634px] overflow-y-auto [scrollbar-width:none]"><div className="rounded-2xl bg-grayscale-50 p-4"><InfoGrid items={[["이름", selectedMember.name], ["Google확인 이메일", selectedMember.email], [frameId === "3066:56069" ? "신청 유형" : "신청유형", selectedMember.sourcePosition === "대표" ? "대표자" : "팀원"], [frameId === "3066:56069" ? "신청 직급" : "신청직급", selectedMember.sourcePosition === "대표" ? "대표자 자동 적용" : selectedMember.sourcePosition]]} /></div><fieldset className="mt-6"><legend className="text-base font-medium leading-[22px]">대표자 여부</legend><div className="mt-2 grid grid-cols-2 gap-2"><SelectChoice selected={representative === false} onClick={() => { setRepresentative(false); setRole("VIEWER"); setPosition(""); }}>팀원</SelectChoice><SelectChoice selected={representative === true} onClick={() => { setRepresentative(true); setRole("ADMIN"); }}>대표자</SelectChoice></div>
      {representative === null && <p className="mt-2 text-sm text-grayscale-600">기존 대표자의 최종 소속 형태를 선택해 주세요.</p>}
    </fieldset>
    {representative === true && <p className="mt-2 flex min-h-[68px] items-center gap-1 rounded-xl bg-[#f8f9fa] p-4 text-sm font-semibold"><Image unoptimized loading="eager" src="/icon/24dp/important.svg" width={20} height={20} alt="" />대표자는 대표자 직급과 관리자 전체 권한이 자동으로 적용돼요.</p>}
    {representative === false && <label className="mt-4 block text-base font-medium leading-[22px]">부여할 직급<span className="relative mt-2 block"><select aria-label="통합 팀원 직급" className={`${onboardingInput} appearance-none pr-10`} style={{ color: position ? undefined : "var(--grayscale-500)" }} value={position} onChange={e => setPosition(e.target.value)}><option value="">함께할 팀원의 직급을 선택해 주세요.</option><option>사원</option><option>대리</option><option>부장</option></select><DownArrowIcon className="pointer-events-none absolute right-3 top-3.5 size-5 text-grayscale-600" /></span></label>}
    <div className="mt-6 border-t border-grayscale-200 pt-6"><FigmaPermissions role={role} onRole={setRole} disabled={representative !== false} roleLabel="부여할 역할" summaryLabel={["3066:56069", "3072:57004"].includes(frameId) ? "모든 권한을 선택했어요!" : undefined} groupTitles={frameId === "3072:57004" ? ["회사 정보 권한", "팀원관리 권한"] : undefined} /></div></div></ReferenceDialog>}
  {reject && <ReferenceDialog variant="notice" icon="no" footerGap={48} panelClassName="[&>div:last-child]:gap-2" title="회사 통합 요청을 거절할까요?" onClose={() => setReject(false)} footer={<><button type="button" className="bg-[#ffebee] text-[#ee2f3f] disabled:opacity-40" disabled={!reason.trim()} onClick={() => { setReject(false); setStage("empty"); setToast("통합 요청을 거절했어요!"); }}>거절하기</button><OnboardingButton onClick={() => setReject(false)}>닫기</OnboardingButton></>}><p>거절하면 지금까지 검토한 내용이 지워지고,<br />회사에게 거절 사유가 함께 전달돼요.</p><label className="mt-[30px] block text-left text-base font-semibold leading-[22px] text-grayscale-700">잠시만요! 거절 사유를 알려주세요.<span className="relative mt-2 block"><textarea aria-label="통합 거절 사유" value={reason} onChange={e => { setReason(e.target.value); setReasonEdited(true); }} maxLength={150} placeholder="회사에게 전달할 거절 사유를 적어주세요." className="block h-[150px] w-full resize-none rounded-lg border border-grayscale-200 p-3 pr-10 text-base font-medium leading-[22px] outline-none placeholder:text-base placeholder:text-grayscale-500" />{reason && <button aria-label="거절 사유 지우기" type="button" className="absolute right-3 top-3 size-5" onClick={() => { setReason(""); setReasonEdited(true); }}><Image unoptimized src="/icon/24dp/close_circle.svg" width={20} height={20} alt="" /></button>}</span></label><p className="mt-4 text-right text-sm font-medium leading-5 text-grayscale-600">{frameId === "3137:60152" && !reasonEdited ? 0 : reason.length}/150</p></ReferenceDialog>}
  {toast && <FigmaToast className="bg-[#212529]!">{toast}</FigmaToast>}
  </div>;
}
function NextBanner({ title, description, button, onClick }: { title: string; description: string; button: string; onClick: () => void }) { return <div className="mt-[50px] flex h-[96px] items-center gap-4 rounded-2xl bg-primary-1000 p-6 text-white"><Image unoptimized loading="eager" src="/icon/24dp/check_circle.svg" width={32} height={32} alt="" /><div><h2 className="text-lg font-bold leading-[25px]">{title}</h2><p className="text-base font-medium leading-[22px] text-grayscale-500">{description}</p></div><button className="ml-auto flex h-12 items-center gap-1 rounded-xl bg-primary-400 px-[18px] text-base font-semibold leading-[22px]" onClick={onClick}>{button}<StrokeRightArrowIcon className="size-5" /></button></div>; }
