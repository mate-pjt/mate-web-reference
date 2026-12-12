"use client";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { useRouter } from "@/lib/fixture-aware-router";
import { RightArrowIcon } from "@/components/icons";
import { useState } from "react";
import { FigmaPageHeading, FigmaToast } from "@/components/ui/figma-page";
import { MyPageShell } from "@/components/my-page-shell";
import { ActionButton, fieldClass } from "@/components/ui/reference-controls";
import { CheckboxSquare } from "@/components/ui/checkbox";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { ServiceVersionInfo } from "./service-version-info";

export function FeedbackPanel() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [saved, setSaved] = useState(false);

  return <><button onClick={() => setOpen(true)} className="mt-[50px] flex h-24 w-full items-center gap-4 rounded-2xl bg-primary-100 p-6 text-left"><Image loading="eager" src="/icon/24dp/mate.svg" width={48} height={48} alt="" /><span className="flex-1"><strong className="block text-lg font-bold leading-[25px] text-grayscale-800">여러분의 의견으로 새로워지는 메이트!</strong><span className="block text-base font-medium leading-[22px] text-grayscale-600">이용 중 불편했던 점이나 바라는 점을 알려주시면 빠르게 반영할게요!</span></span><span className="flex h-12 shrink-0 items-center gap-1 px-[18px] text-base font-semibold text-[#2562b9]">의견 보내기 <RightArrowIcon className="size-5" /></span></button>{open ? <ReferenceDialog title="메이트에 의견 보내기" onClose={() => setOpen(false)} footer={<ActionButton disabled={!text.trim()} onClick={() => setSaved(true)}>의견 작성 완료</ActionButton>}><textarea aria-label="의견" value={text} maxLength={2000} onChange={e => { setText(e.target.value); setSaved(false); }} placeholder="메이트에 바라는 점을 자유롭게 작성해 주세요." className="min-h-40 w-full rounded-lg border border-grayscale-200 p-3" />{saved ? <p role="status" className="mt-3 text-primary-500">작성한 의견은 이 화면에 보관돼요. 의견 전송 기능은 준비 중이에요.</p> : null}</ReferenceDialog> : null}</>;
}
export function SettingsScreen({ page = "main", preview = false, initialModal, frameId }: { page?: "main" | "account" | "service"; preview?: boolean; initialModal?: "logout" | "withdraw" | "password" | "complete"; frameId?: string }) {
  const router = useRouter();
  const { authentication, logout } = useAuthSession();
  const [modal, setModal] = useState<"logout" | "withdraw" | "password" | "complete" | "service" | null>(initialModal ?? (page === "service" ? "service" : null));
  const [agree, setAgree] = useState(["3139:56044", "3139:53295"].includes(frameId ?? ""));
  const [password, setPassword] = useState(frameId === "3139:53295" ? "000000000" : "");
  const [toast, setToast] = useState(frameId === "3139:53395");
  const [error, setError] = useState("");
  const prefix = preview ? "/preview" : "";
  function cancelWithdraw() { setModal(null); setToast(true); }
  const content = page !== "account" ? <>
    <FigmaPageHeading title="설정을 관리해볼까요?" description="서비스 이용에 필요한 모든 설정을 한곳에서 관리할 수 있어요." />
    <div className="mt-8 grid gap-4 sm:grid-cols-3">{[{ href: "account", icon: "figma/setting-colored", title: frameId === "3139:52557" ? "계정정보 관리" : "계정 관리", description: "계정을 더 안전하게 지킬 수 있어요." }, { href: "notifications", icon: "alarm_color", title: "알림 설정", description: "중요한 소식을 놓치지 설정할까요?" }, { href: "service", icon: "figma/question-colored", title: "서비스 이용안내", description: "서비스 이용안내를 확인해요." }].map(item => {
      const inner = <><Image loading="eager" src={item.icon.startsWith("figma/") ? `/icon/${item.icon}.png` : `/icon/24dp/${item.icon}.svg`} width={56} height={56} alt="" className="mx-auto mb-4" /><h2 className="text-xl font-bold leading-7">{item.title}</h2><p className="mt-1 text-base font-medium leading-[22px] text-grayscale-600">{item.description}</p></>;
      const className = "h-[174px] rounded-[20px] bg-grayscale-50 px-5 py-6 text-center transition-colors hover:bg-primary-100";
      return item.href === "service" ? <button key={item.href} className={className} onClick={() => setModal("service")}>{inner}</button> : <Link key={item.href} href={`${prefix}/my/settings/${item.href}`} className={className}>{inner}</Link>;
    })}</div><FeedbackPanel />
  </> : <>
    <h1 className="text-lg font-bold leading-[25px]">계정 관리</h1>
    <div className="mt-10"><p className="text-base font-bold leading-[22px]">이메일 주소</p><p className="mt-2 text-sm font-semibold leading-5 text-grayscale-800">{preview ? "abcd@mate.com" : authentication?.account.email ?? "로그인이 필요해요"}</p></div>
    <div className="mt-4 flex h-[70px] items-center justify-between border-t border-grayscale-200"><span className="text-sm font-medium text-grayscale-600">메이트를 더이상 이용하지 않으시나요?</span><button disabled={!preview} className="relative top-[0.5px] px-4 text-base font-semibold leading-[22px] text-grayscale-600 disabled:opacity-50" onClick={() => setModal("withdraw")}><span className="block min-w-[56px]">탈퇴하기</span></button></div>
    {!preview ? <p className="text-sm text-grayscale-600">회원 탈퇴는 준비 중이에요. 현재 이 화면에서 계정을 삭제할 수 없으며, Google 비밀번호를 입력할 필요가 없어요.</p> : null}
  </>;
  return <>
    {page !== "account" ? <MyPageShell current="settings" preview={preview} onLogout={() => setModal("logout")}>{content}</MyPageShell> : <div data-figma-screen={frameId} className="min-h-[calc(100dvh-56px)] bg-grayscale-50 px-5 pb-16 pt-[30px]"><div className="mx-auto max-w-[1180px]"><p className="mb-4 flex h-[22px] items-center gap-1 text-base font-medium leading-[22px]"><Link href={`${prefix}/my`} className="w-[70px] shrink-0 text-grayscale-600">마이페이지</Link><RightArrowIcon className="size-4 text-grayscale-600" /><strong className="text-grayscale-800">계정 관리</strong></p><div className="min-h-[250px] rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]">{content}</div></div></div>}
    {modal === "service" ? <ReferenceDialog
      variant="notice"
      title="서비스 이용안내"
      titleClassName="text-[#343a40]!"
      panelClassName="rounded-[20px]! inset-ring inset-ring-grayscale-200 [&>button]:text-grayscale-700"
      footerGap={48}
      onClose={() => setModal(null)}
      footer={<ActionButton onClick={() => setModal(null)}>확인</ActionButton>}
    >
      <ServiceVersionInfo preview={preview} />
    </ReferenceDialog> : null}
    {modal === "logout" ? <ReferenceDialog variant="notice" offsetY={2} title="정말 로그아웃하시겠어요?" onClose={() => setModal(null)} footer={<><button className="bg-grayscale-50 text-grayscale-600" onClick={() => { if (preview) { window.location.href = "/preview/home"; return; } void logout().then(() => { router.push("/"); }).catch(() => setError("로그아웃에 실패했어요. 다시 시도해 주세요.")); }}>로그아웃하기</button><ActionButton onClick={() => setModal(null)}>취소</ActionButton></>}>안전하게 로그아웃한 뒤, 첫 화면으로 돌아갈게요!{error ? <p role="alert" className="mt-3 text-danger">{error}</p> : null}</ReferenceDialog> : null}
    {preview && (modal === "withdraw" || modal === "password") ? <ReferenceDialog variant="form" footerGap={48} paddingBottom={22} title={"사장님! 메이트 탈퇴를\n원하시나요?"} onClose={() => setModal(null)} footer={<><ActionButton tone="danger" className="text-[#e65555]! bg-[#f8eeef]!" disabled={!agree || !password} onClick={() => { if (preview) setModal("complete"); else setError("회원 탈퇴 기능은 준비 중이에요. 계정은 변경되지 않았어요."); }}>탈퇴하기</ActionButton><ActionButton onClick={cancelWithdraw}>계속 이용하기</ActionButton></>}><div className="rounded-2xl bg-[#f8f9fa] p-6 text-sm font-medium leading-5"><p className="mb-4 flex items-center gap-1 font-semibold"><Image loading="eager" src="/icon/24dp/important.svg" width={20} height={20} alt="" />탈퇴 전 확인해주세요!</p><ul className="list-disc pl-4 text-base leading-[22px] text-grayscale-600"><li>마이페이지 내 회원님의 모든 정보가 삭제돼요.</li><li>탈퇴 시 모든 데이터는 복구가 불가능합니다.</li></ul></div><div className="mt-6 flex h-6 items-center gap-2 text-base font-medium leading-[22px]"><CheckboxSquare ariaLabel="상기내용을 확인했습니다." checked={agree} onCheckedChange={setAgree} /><span onClick={() => setAgree(!agree)}>상기내용을 확인했습니다.</span></div>{agree && <label className="mt-6 block text-base font-medium leading-[22px]">현재 비밀번호<span className="relative mt-2 block"><input type="password" autoComplete="off" className={`${fieldClass} pr-10 text-base! placeholder:text-grayscale-500`} value={password} onChange={e => setPassword(e.target.value)} placeholder="지금 사용하고 있는 비밀번호를 입력해주세요." />{password && <button aria-label="비밀번호 지우기" type="button" onClick={() => setPassword("")} className="absolute right-3 top-3.5 size-5"><Image src="/icon/24dp/close_circle.svg" width={20} height={20} alt="" /></button>}</span></label>}{error && <p role="status" className="mt-3 text-danger">{error}</p>}</ReferenceDialog> : null}
    {preview && modal === "complete" ? <ReferenceDialog variant="notice" icon="check_circle" title="탈퇴완료!" onClose={() => setModal(null)} footer={<ActionButton onClick={() => { setModal(null); setPassword(""); setAgree(false); }}>확인</ActionButton>}>회원 탈퇴가 완료되었어요.<br />더 나은 서비스로 다시 만나뵐 수 있도록 노력할게요.</ReferenceDialog> : null}
    {toast && <FigmaToast icon="heart_color">메이트와 다시 함께해주셔서 감사드려요!</FigmaToast>}
  </>;
}
