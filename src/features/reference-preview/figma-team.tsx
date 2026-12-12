"use client";
import { TeamRequestRow, teamRequestButtonClass } from "@/features/team-preview/team-request-presentation";
import Image from "@/components/ui/figma-image";
import { RightArrowIcon } from "@/components/icons";
import { useEffect, useState } from "react";
import { MyPageShell } from "@/components/my-page-shell";
import { FigmaPageHeading, FigmaToast } from "@/components/ui/figma-page";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { TextInput } from "@/components/ui/input";
import { OnboardingButton, onboardingInput, SelectChoice } from "./figma-onboarding-ui";
import { FigmaPermissions, type FigmaRole } from "./figma-permissions";
import { CompanyPermissionSelector } from "@/features/team-preview/company-permission-selector";
import { MembershipReviewSummary } from "@/features/team-preview/team-membership-request-review";
import { TeamMembershipRequestReviewForm } from "@/features/team-preview/team-membership-request-review-form";
import type { CompanyMembershipRequestReviewResponse } from "@/data/company-membership/review-api-types";
import { previewApproval, previewPermissionDefinitions } from "./live-fixtures/company";

const reviewRequest: CompanyMembershipRequestReviewResponse = {
  accountId: 44, companyId: 77, requestId: 6, version: 1, status: "PENDING",
  accountName: "박상훈상", googleVerifiedEmail: "sjhty@gmail.com", message: "김용찬",
  requestedRepresentative: true, requestedPositionId: null, requestedPositionName: null, proposedPositionName: null,
  rejectionReason: null, appliedRepresentative: null, appliedPositionId: null, appliedPositionName: null,
  appliedMembershipId: null, appliedRole: null, appliedPermissions: [],
  capabilities: { canReview: true, canEditPosition: true, canManagePermissions: true, canApproveRepresentative: true },
  createdAt: "2026-08-26T10:00:00+09:00", updatedAt: "2026-08-26T10:00:00+09:00", completedAt: null,
};

const reviewPositions = [
  { id: 1, name: "대표", type: "REPRESENTATIVE", system: true, version: 1, createdAt: reviewRequest.createdAt, updatedAt: reviewRequest.updatedAt },
  { id: 3, name: "대리", type: "CUSTOM", system: false, version: 1, createdAt: reviewRequest.createdAt, updatedAt: reviewRequest.updatedAt },
] as const;

const roleNames = { VIEWER: "뷰어", ADMIN: "관리자", AGENT: "대리인" };
type TeamTab = "members" | "requests" | "positions";
type TeamModal = "invite" | "resend" | "cancel" | "review" | null;
const detailIds = ["3137:53331", "3137:53557", "3137:53782", "3137:54225", "3137:54443", "3137:54779"];
export function FigmaTeam({ frameId = "3137:52278" }: { frameId?: string }) {
  const reviewPage = frameId === "3137:53154" || frameId === "4054:77166";
  const positionPage = ["3137:53220", "3137:53254", "3137:53288"].includes(frameId);
  const requestPage = ["3137:52873", "3137:52911", "3137:52951", "3137:52990", "3137:53030", "3137:53193"].includes(frameId);
  const [tab, setTab] = useState<TeamTab>(positionPage ? "positions" : requestPage ? "requests" : "members");
  const [detail, setDetail] = useState(detailIds.includes(frameId));
  const [representative, setRepresentative] = useState(["3137:53331", "3137:53557"].includes(frameId));
  const [role, setRole] = useState<FigmaRole>(representative ? "ADMIN" : "VIEWER");
  const [dirty, setDirty] = useState(frameId === "3137:54779");
  const [position, setPosition] = useState(representative ? "대표자" : "사원");
  const [modal, setModal] = useState<TeamModal>(frameId === "3137:52847" ? "invite" : frameId === "3137:52911" ? "resend" : frameId === "3137:52990" ? "cancel" : reviewPage ? "review" : null);
  const [invites, setInvites] = useState(["3137:52873", "3137:52911", "3137:52951", "3137:52990", "3137:53030", "3137:53069"].includes(frameId));
  const [request, setRequest] = useState(reviewPage || ["3137:53069", "3137:53117"].includes(frameId));
  const [approval, setApproval] = useState<ReturnType<typeof previewApproval>>(null);
  const [empty, setEmpty] = useState(["3137:52823", "3137:52847", "3137:53193"].includes(frameId));
  const [positions, setPositions] = useState(frameId === "3137:53288" ? ["대표자", "사원"] : ["대표자"]);
  const [newPosition, setNewPosition] = useState(frameId === "3137:53254" ? "사원" : "");
  const [renaming, setRenaming] = useState<number | null>(null);
  const [toast, setToast] = useState(frameId === "3137:52419" ? "김인중님 권한을 성공적으로 변경했어요!" : frameId === "3137:52951" ? "초대를 다시 보냈어요!" : frameId === "3137:53030" ? "보낸 초대를 취소했어요!" : frameId === "3137:53193" ? "팀원 합류 신청을 거절했어요!" : frameId === "3137:53288" ? "새로운 직급이 추가됐어요!" : "");
  const [inviteName, setInviteName] = useState(modal === "resend" ? "김인중" : "");
  const [email, setEmail] = useState(modal === "resend" ? "injoong928@gmail.com" : "");
  const [inviteRepresentative, setInviteRepresentative] = useState(false);
  const [invitePosition, setInvitePosition] = useState(modal === "resend" ? "+직접 추가하기" : "");
  const [inviteRole, setInviteRole] = useState<FigmaRole>(modal === "resend" ? "ADMIN" : "VIEWER");
  const approvedDetail = !representative && approval;
  const readonly = frameId === "3137:54225" || !!approvedDetail;
  const memberName = approval ? reviewRequest.accountName : "김인중";
  const memberEmail = approval ? reviewRequest.googleVerifiedEmail : "injoong928@gmail.com";
  const memberRole = approval?.role ?? "VIEWER";
  const memberPosition = approval?.position.name ?? "사원";
  const joined = approval ? reviewRequest.updatedAt.slice(0, 10) : "2024-03-15";
  const showRequests = tab === "requests" || (!approval && (invites || request || empty));
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 5000); return () => clearTimeout(t); }, [toast]);
  function openMember(isRepresentative: boolean) { setRepresentative(isRepresentative); setRole(isRepresentative ? "ADMIN" : memberRole); setPosition(isRepresentative ? "대표자" : memberPosition); setDirty(false); setDetail(true); }
  function openInvite() { setInviteName(""); setEmail(""); setInviteRole("VIEWER"); setInvitePosition(""); setModal("invite"); }
  const name = representative ? "김용찬" : memberName;
  const main = detail ? <div className={`min-h-[calc(100dvh-56px)] bg-grayscale-50 px-5 pt-[30px] ${readonly ? "pb-20" : "pb-[66px]"}`}><div className={`mx-auto max-w-[1100px] ${readonly ? "xl:-translate-x-[41px]" : ""}`}><nav className="mb-4 flex h-[22px] items-center gap-1 text-base font-medium leading-[22px]"><button className="text-grayscale-600" onClick={() => setDetail(false)}>함께하는 팀원</button><RightArrowIcon className="size-4 text-grayscale-600" /><span className="font-bold text-grayscale-800"><span>{name}님</span> 정보</span></nav><section className="rounded-[20px] bg-white p-6 shadow-[0_0_40px_#0000000a]"><div className="flex h-20 items-center gap-6"><div className="grid size-20 place-items-center rounded-full bg-grayscale-50"><Image unoptimized loading="eager" src="/icon/24dp/ceo.svg" width={60} height={60} alt="" /></div><div><div className="flex items-center gap-2"><h1 className="text-2xl font-bold leading-[34px]">{name}님</h1><span className={`inline-flex h-[29px] w-[66px] items-center justify-center rounded-md text-base font-semibold leading-[22px] ${representative ? "bg-primary-50 text-primary-400" : "bg-grayscale-50 text-grayscale-800"}`}>{representative ? "관리자" : roleNames[memberRole]}</span></div><p className="mt-2 text-sm font-medium leading-5 text-grayscale-500">{representative ? "finemes09@gmail.com" : memberEmail} · Google 계정 연동됨</p></div></div><dl className="mt-6 grid grid-cols-2 gap-2">{[["마지막 로그인", approvedDetail ? "-" : "2026. 08. 26. 오후 11:02"], ["가입일", approvedDetail ? joined : "2024. 03. 15."], ["생년월일", representative || approvedDetail ? "-" : "1994.09.28"], ["핸드폰번호", representative || approvedDetail ? "-" : "010.3239.6709"]].map(([label, value]) => <div className="h-[94px] rounded-xl bg-grayscale-50 p-4" key={label}><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-5 text-base font-semibold leading-[22px]">{value}</dd></div>)}</dl>{representative && <div className="mt-4 flex h-[62px] items-center gap-1 rounded-xl bg-primary-50 p-5 text-base font-semibold text-primary-400"><Image unoptimized loading="eager" src="/icon/24dp/exclamation.svg" width={20} height={20} alt="" />대표자는 직급과 모든 권한을 변경할 수 없어요!</div>}</section><section className="mt-4 rounded-[20px] bg-white p-6 shadow-[0_0_40px_#0000000a]"><h2 className="mb-6 text-lg font-bold leading-[25px]">직급설정</h2><label className="block text-base font-medium leading-[22px] text-grayscale-800">직급<select disabled={representative || readonly} value={position} onChange={e => { setPosition(e.target.value); setDirty(true); }} className={`${onboardingInput} mt-2 ${representative ? "disabled:!bg-grayscale-100" : readonly ? "disabled:!bg-white" : ""}`}><option>대표자</option><option>사원</option><option>대리</option><option>부장</option>{approvedDetail && !["사원", "대리", "부장"].includes(memberPosition) && <option>{memberPosition}</option>}</select></label></section><section className="mt-4 rounded-[20px] bg-white p-6 shadow-[0_0_40px_#0000000a]"><h2 className="mb-6 text-lg font-bold leading-[25px]">역할설정</h2>
      {approvedDetail ? <CompanyPermissionSelector
        roleLabel="부여된 역할"
        definitions={previewPermissionDefinitions}
        preset={approvedDetail.role}
        exactPermissionCodes={new Set(approvedDetail.permissions)}
        extraPermissionCodes={new Set()}
        canManagePermissions={false}
        readOnlyMessage="승인한 팀원의 권한은 보기만 할 수 있어요."
        readOnlyMessageHidden
        disabled
        expandedGroupSpacing
        onSelectionChange={() => {}}
      /> : <FigmaPermissions groupGap={["3137:53331", "3137:54443", "3137:54779"].includes(frameId) ? 24 : 8} roleLabel="부여된 역할" key={`${name}-${frameId}`} role={role} onRole={setRole} expanded={["3137:53331", "3137:54443", "3137:54779"].includes(frameId)} disabled={representative || readonly} changed={frameId === "3137:54779"} onChange={() => setDirty(true)} />}
    </section><div className={`flex h-12 items-center justify-end gap-2 ${["3137:53331", "3137:54443", "3137:54779"].includes(frameId) ? "mt-6" : "mt-4"}`}><button className="h-12 w-[151px] rounded-xl bg-grayscale-50 px-[18px] text-base font-semibold leading-[22px] text-grayscale-800" onClick={() => setDetail(false)}>목록으로 돌아가기</button>{!readonly && <button disabled={!dirty || representative} className={`h-12 rounded-xl bg-primary-400 px-[18px] text-base font-semibold leading-[22px] text-white disabled:opacity-40 ${["3137:54443", "3137:54779"].includes(frameId) ? "w-[151px]" : "w-[123px]"}`} onClick={() => { setDetail(false); setToast("김인중님 권한을 성공적으로 변경했어요!"); }}>권한 저장하기</button>}</div></div></div> : <MyPageShell current="team" preview><FigmaPageHeading title="우리 팀원을 한곳에서 관리해요!" description="팀원의 역활을 확인하고 정보를 편집할 수 있어요." /><div className="mt-8 flex gap-2">{([["members", approval ? "팀원 2" : "팀원 1", "person"], ["requests", "팀원 신청", "person"], ["positions", "직급 관리", "career"]] as const).map(([key, label, icon]) => <button key={key} type="button" className={`flex h-[45px] items-center gap-2 rounded-xl px-[18px] text-lg font-bold leading-[25px] ${tab === key ? key === "members" ? "bg-grayscale-900 text-white" : "bg-grayscale-800 text-white" : "bg-grayscale-50 text-grayscale-800"}`} onClick={() => { setTab(key); if (key === "requests" && !invites && !request) setEmpty(true); }}>{key === "members" ? <Image unoptimized loading="eager" src="/icon/figma/society.png" width={24} height={24} alt="" /> : icon === "person" ? <Image unoptimized loading="eager" src="/icon/figma/team-person.png" width={24} height={24} alt="" /> : <Image unoptimized loading="eager" src={`/icon/24dp/${icon}.svg`} width={24} height={24} alt="" />}{label}</button>)}</div>
    {tab === "positions" ? <div className="mt-12 px-6"><form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (!newPosition.trim() || positions.includes(newPosition.trim())) return; if (renaming !== null) setPositions(v => v.map((p, i) => i === renaming ? newPosition.trim() : p)); else setPositions(v => [...v, newPosition.trim()]); setRenaming(null); setNewPosition(""); setToast("새로운 직급이 추가됐어요!"); }}><TextInput aria-label="직급 이름" placeholder="추가할 직급 이름을 입력해주세요." className="flex-1" maxLength={30} value={newPosition} onValueChange={setNewPosition} /><button className="h-12 shrink-0 rounded-xl bg-primary-400 px-[18px] text-base font-semibold text-white">{renaming !== null ? "이름 저장" : "직급 추가"}</button></form><div className="mt-4 flex h-[62px] items-center gap-1 rounded-xl bg-primary-50 p-5 text-base font-semibold text-primary-400"><Image unoptimized loading="eager" src="/icon/24dp/exclamation.svg" width={20} height={20} alt="" />대표자 직급은 수정할 수 없으며, 일반 직급은 사용 중인 구성원의 직급을 먼저 바꾼 뒤 삭제할 수 있어요.</div><div className="mt-10 space-y-2">{positions.map((p, i) => <div key={p} className="flex h-[78px] items-center gap-5 text-base font-medium text-grayscale-800 leading-[22px]"><span className="w-[88px] font-bold">{p}</span><span className="rounded-md bg-primary-50 px-3 py-1 font-semibold text-primary-400">{i === 0 ? "기본 설정" : "사용자 지정"}</span><button disabled={i === 0} className="ml-auto rounded-md bg-primary-50 px-3 py-2 font-semibold text-primary-400 disabled:opacity-30" onClick={() => { setRenaming(i); setNewPosition(p); }}>이름변경</button><button disabled={i === 0} className="rounded-md bg-[#fff3f4] px-2 py-2 font-semibold text-[#ee2f3f] disabled:opacity-30" onClick={() => setPositions(v => v.filter((_, j) => i !== j))}>삭제</button></div>)}</div></div> : showRequests && empty ? <div className={`absolute left-1/2 w-[369px] -translate-x-1/2 text-center ${frameId === "3137:52847" ? "top-[495px]" : "top-[515px]"}`}><Image unoptimized loading="eager" src="/icon/figma/letter.png" width={frameId === "3137:52847" ? 120 : 80} height={frameId === "3137:52847" ? 120 : 80} alt="" className="mx-auto" /><h2 className="mt-4 text-xl font-bold leading-7">{frameId === "3137:52847" ? <>아직 대기 중인<br />초대한 팀원이나 신청이 없어요!</> : <>아직 대기 중인 초대한 팀원이나<br />합류 신청이 없어요.</>}</h2><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">새로운 팀원을 초대하고<br />함께 일을 시작해 보세요.</p><button className={`${frameId === "3137:52847" ? "mt-[52px]" : "mt-[50px]"} h-12 rounded-xl bg-primary-400 px-[18px] text-base font-semibold text-white`} onClick={openInvite}>팀원 초대하기</button></div> : showRequests && (invites || request) ? <div className="mt-6"><div className="flex h-[112px] items-center gap-4 rounded-2xl bg-grayscale-50 p-6"><Image unoptimized loading="eager" src={invites && request ? "/icon/24dp/check_circle.svg" : request ? "/icon/figma/shakehand.png" : "/icon/figma/hourglass.png"} width={64} height={64} alt="" /><div><p className="flex items-center gap-2 text-lg font-bold leading-[25px]">{invites && request ? "보낸 초대와 들어온 신청을 한곳에 모아뒀어요!" : request ? "우리 팀 합류를 원하는 팀원이 있어요!" : "초대한 팀원이 수락을 기다리고 있어요!"}<span className="text-primary-400">{invites && request ? "2명" : "1명"}</span></p><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">{invites && request ? "내가 초대한 팀원과 우리 팀에 들어온 신청이에요." : request ? "신청 정보를 확인하고 승인해 팀원으로 맞아주세요." : "상대가 이메일을 확인하고 수락하면 팀원으로 합류해요."}</p></div><button className="ml-auto h-12 rounded-xl bg-primary-400 px-[18px] text-base font-semibold leading-[22px] text-white" onClick={openInvite}>새 팀원 초대하기</button></div><div className={`mt-6 grid gap-4 ${invites && request ? "grid-cols-2" : ""}`}>{invites && <RequestRow onCancel={() => setModal("cancel")} onAction={() => { setInviteName("김인중"); setEmail("injoong928@gmail.com"); setInvitePosition("+직접 추가하기"); setInviteRole("ADMIN"); setModal("resend"); }} />}{request && <RequestRow request onAction={() => setModal("review")} />}</div></div> : <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[1000px] table-fixed border-separate border-spacing-0 whitespace-nowrap text-left text-base font-medium text-grayscale-800 leading-[22px]"><colgroup>{[90, 431, 90, 90, 112, 159, 208].map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup><thead><tr className="h-[46px] text-grayscale-600">{["이름", "이메일", "직급", "역할", "가입일", "마지막 로그인", "작업"].map((label, i) => <th key={label} className={`px-4 font-semibold ${i === 4 || i === 5 ? "pr-2!" : ""} ${i > 2 ? "text-right" : ""}`}>{label}</th>)}</tr></thead><tbody>{(frameId === "3137:52702" ? [true] : [true, false]).map(isRepresentative => <tr key={String(isRepresentative)} className={`h-[60px] ${isRepresentative ? "[&>td]:bg-grayscale-50" : ""}`}><td className="rounded-l-lg px-4">{isRepresentative ? "김용찬" : memberName}</td><td className="px-4">{isRepresentative ? "finemes09@gmail.com" : memberEmail}</td><td className="px-4">{isRepresentative ? "대표" : memberPosition}</td><td className="px-2"><span className={`inline-flex w-[66px] justify-center rounded-md px-1 py-1 font-semibold ${isRepresentative ? "bg-primary-50 text-primary-400" : "bg-grayscale-50 text-grayscale-800"}`}>{isRepresentative ? "관리자" : roleNames[memberRole]}</span></td><td className="px-4 pr-2! text-right">{isRepresentative ? "2024-03-15" : joined}</td><td className="px-4 pr-2! text-right">{!isRepresentative && approval ? "-" : "2026-03-24 14:32"}</td><td className="rounded-r-lg px-4 text-right"><button className="h-9 rounded-lg bg-primary-50 px-6 font-semibold text-primary-400" onClick={() => openMember(isRepresentative)}>{isRepresentative || approval || frameId === "3137:52561" ? "보기" : "편집"}</button></td></tr>)}</tbody></table></div>}
  </MyPageShell>;
  function finishReview(approved: boolean) {
    setRequest(false);
    setEmpty(!approved && !invites);
    setTab(approved ? "members" : "requests");
    setToast(approved ? "새 팀원의 합류를 승인했어요!" : "팀원 합류 신청을 거절했어요!");
    setModal(null);
  }
  return <div data-figma-screen={frameId} className="min-h-[calc(100dvh-56px)]">{main}
    {modal === "review" && <TeamMembershipRequestReviewForm
      presentation="dialog"
      request={reviewRequest}
      definitions={previewPermissionDefinitions}
      positions={reviewPositions}
      summary={<MembershipReviewSummary request={reviewRequest} />}
      initialDraft={reviewPage ? { representative: false, position: { kind: "NEW", name: "사원" }, preset: "VIEWER", extraPermissionCodes: new Set() } : undefined}
      operation={null}
      onApprove={command => {
        const result = previewApproval(command, reviewPositions);
        if (!result) return;
        setApproval(result);
        finishReview(true);
      }}
      onReject={() => finishReview(false)}
      onClose={() => setModal(null)}
    />}
    {(modal === "invite" || modal === "resend") && <ReferenceDialog variant="form" wide title={modal === "invite" ? "초대할 팀원의\n정보와 권한을 설정해주세요!" : "초대한 팀원의\n정보와 권한이에요!"} onClose={() => setModal(null)} footer={<>{modal !== "invite" && <OnboardingButton secondary onClick={() => setModal(null)}>돌아가기</OnboardingButton>}<OnboardingButton disabled={modal === "invite" && (!inviteName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !invitePosition)} onClick={() => { setInvites(true); setEmpty(false); setTab("requests"); setToast(modal === "resend" ? "초대를 다시 보냈어요!" : "팀원을 초대했어요!"); setModal(null); }}>{modal === "invite" ? "팀원 초대하기" : "재발송"}</OnboardingButton></>}><div className="relative h-[634px]"><div className="h-full overflow-y-auto pb-12 [scrollbar-width:none]"><label className="mb-4 block text-base font-medium leading-[22px]">팀원명<input className={`${onboardingInput} mt-2`} value={inviteName} onChange={e => setInviteName(e.target.value)} placeholder="초대할 팀원명을 입력해주세요." /></label><label className="mb-4 block text-base font-medium leading-[22px]">이메일<input className={`${onboardingInput} mt-2`} value={email} onChange={e => setEmail(e.target.value)} placeholder="초대할 팀원의 이메일을 입력해주세요." type="email" /></label>
      <fieldset><legend className="text-base font-medium leading-[22px]">대표자 여부</legend><div className="mt-2 grid grid-cols-2 gap-2"><SelectChoice selected={!inviteRepresentative} onClick={() => setInviteRepresentative(false)}>팀원</SelectChoice><SelectChoice selected={inviteRepresentative} onClick={() => { setInviteRepresentative(true); setInviteRole("ADMIN"); setInvitePosition("대표자"); }}>대표자</SelectChoice></div></fieldset><p className="mt-2 flex min-h-[68px] items-center gap-1 rounded-xl bg-[#f8f9fa] p-4 text-sm font-semibold"><Image unoptimized loading="eager" src="/icon/24dp/important.svg" width={20} height={20} alt="" />대표자는 모든 권한을 제한 없이 사용할 수 있어요.</p>{!inviteRepresentative && <label className="mt-4 block text-base font-medium leading-[22px]">부여할 직급<select className={`${onboardingInput} mt-2`} value={invitePosition} onChange={e => setInvitePosition(e.target.value)}><option value="">초대할 팀원의 직급을 선택해주세요.</option><option>+직접 추가하기</option><option>사원</option><option>대리</option></select>{invitePosition === "+직접 추가하기" && <input aria-label="새 직급" value={position} onChange={e => setPosition(e.target.value)} className={`${onboardingInput} mt-2`} />}</label>}<div className="mt-6 border-t border-grayscale-200 pt-6"><FigmaPermissions role={inviteRole} onRole={setInviteRole} disabled={inviteRepresentative} groupTitles={modal === "invite" ? ["회사 정보 권한", "팀원관리 권한"] : undefined} /></div></div><div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-white/0 to-white" /></div></ReferenceDialog>}
    {modal === "cancel" && <ReferenceDialog variant="notice" icon="figma/letter-cancel" title="보낸 초대를 취소할까요?" onClose={() => setModal(null)} footer={<><OnboardingButton secondary onClick={() => { setInvites(false); setEmpty(!request); setModal(null); setToast("보낸 초대를 취소했어요!"); }}>초대 취소하기</OnboardingButton><OnboardingButton onClick={() => setModal(null)}>돌아가기</OnboardingButton></>}>취소하면 상대방이 초대를 수락할 수 없게 돼요.</ReferenceDialog>}
    {toast && <FigmaToast>{toast}</FigmaToast>}
  </div>;
}
function RequestRow({ request, onCancel, onAction }: { request?: boolean; onCancel?: () => void; onAction: () => void }) { return <TeamRequestRow kind={request ? "request" : "invitation"} email="finemes09@gmail.com" description={request ? "도정장 · 2026.09.05 합류 요청" : "관리자 ∙ 2026.09.02 초대 (5일 후 만료)"} actions={<>{!request && <button className="h-9 rounded-lg bg-[#ffebee] px-4 text-base font-semibold text-[#ee2f3f]" onClick={onCancel}>초대취소</button>}<button onClick={onAction} className={teamRequestButtonClass}>{request ? "검토" : "재발송"}</button></>} />; }
