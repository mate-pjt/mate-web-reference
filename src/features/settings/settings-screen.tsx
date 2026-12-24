"use client";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { useRouter } from "@/lib/fixture-aware-router";
import { RightArrowIcon } from "@/components/icons";
import { useState } from "react";
import { FigmaPageHeading } from "@/components/ui/figma-page";
import { MENU_WITHOUT_COMPANY, MyPageShell } from "@/components/my-page-shell";
import { ActionButton } from "@/components/ui/reference-controls";
import { AccountWithdrawal } from "./account-withdrawal";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { FeedbackPanel } from "./feedback-panel";
import { ServiceVersionInfo } from "./service-version-info";
import { LegalLinks } from "@/features/legal/legal-links";


export function SettingsScreen({ page = "main", preview = false, initialModal, frameId }: {
  page?: "main" | "account" | "service";
  preview?: boolean;
  initialModal?: "logout";
  frameId?: string;
}) {
  const router = useRouter();
  const { authentication, logout } = useAuthSession();
  const [modal, setModal] = useState<"logout" | "service" | "complete" | null>(() => {
    if (page === "account") {
      return preview && frameId === "3139:56270" ? "complete" : null;
    }
    return initialModal ?? (page === "service" ? "service" : null);
  });
  const [error, setError] = useState("");
  const prefix = preview ? "/preview" : "";
  function closeCompletion() {
    setModal(null);
    if (!preview) router.replace("/");
  }
  const content = page !== "account" ? <>
    <FigmaPageHeading title={<span className="relative top-px text-[#212529]">설정을 관리해볼까요?</span>} description="서비스 이용에 필요한 모든 설정을 한곳에서 관리할 수 있어요." />
    <div className="mt-8 grid gap-4 sm:grid-cols-3">{[{ href: "account", icon: "figma/setting-colored", title: frameId === "3139:52557" ? "계정정보 관리" : "계정 관리", description: "계정을 더 안전하게 지킬 수 있어요." }, { href: "notifications", icon: "alarm_color", title: "알림 설정", description: "중요한 소식을 놓치지 설정할까요?" }, { href: "service", icon: "figma/question-colored", title: "서비스 이용안내", description: "서비스 이용안내를 확인해요." }].map(item => {
      const inner = <><Image unoptimized loading="eager" src={item.icon.startsWith("figma/") ? `/icon/${item.icon}.png` : `/icon/24dp/${item.icon}.svg`} width={56} height={56} alt="" className="mx-auto mb-4" /><h2 className="text-xl font-bold leading-7 text-[#343a40]">{item.title}</h2><p className="relative top-px mt-1 text-base font-medium leading-[22px] text-grayscale-600">{item.description}</p></>;
      const className = "h-[174px] rounded-[20px] bg-grayscale-50 px-5 py-6 text-center transition-colors hover:bg-primary-100";
      return item.href === "service" ? <button key={item.href} className={className} onClick={() => setModal("service")}>{inner}</button> : <Link key={item.href} href={`${prefix}/my/settings/${item.href}`} className={className}>{inner}</Link>;
    })}</div><FeedbackPanel preview={preview} returnTo="/my/settings" />
  </> : <>
    <h1 className="text-lg font-bold leading-[25px] text-[#343a40]">계정 관리</h1>
    <div className="mt-10">
      <p className="relative top-px text-base font-bold leading-[22px] text-[#343a40]">이메일 주소</p>
      <p className="mt-2 text-sm font-semibold leading-5 text-grayscale-700">
        {preview ? "abcd@mate.com" : authentication?.account.email ?? "로그인이 필요해요"}
      </p>
    </div>
    <div className="mt-4 flex min-h-[71px] items-center justify-between border-t border-grayscale-200 text-grayscale-600">
      <span className="text-sm font-medium leading-5">메이트를 더이상 이용하지 않나요?</span>
      <AccountWithdrawal key={preview ? frameId : authentication?.account.id} preview={preview} frameId={frameId}
        onSessionEnded={setError}
        onComplete={() => { setError(""); setModal("complete"); }} />
    </div>
    {!preview && !authentication && error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
  </>;
  return <>
    {page !== "account" ? <MyPageShell current="settings" preview={preview} visible={preview || authentication?.companyContext ? undefined : MENU_WITHOUT_COMPANY} onLogout={() => setModal("logout")}>{content}</MyPageShell> : <div data-figma-screen={frameId} className="min-h-[calc(100dvh-56px)] bg-grayscale-50 px-5 pb-16 pt-[30px]"><div className="mx-auto max-w-[1180px]"><p className="relative top-px mb-4 flex h-[22px] items-center gap-1 text-base font-medium leading-[22px]"><Link href={`${prefix}/my`} className="w-[70px] shrink-0 text-grayscale-600">마이페이지</Link><RightArrowIcon className="size-4 text-grayscale-600" /><strong className="text-grayscale-700">계정 관리</strong></p><div className="min-h-[250px] rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]">{content}</div></div></div>}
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
      <div className="mt-4 flex items-center justify-center gap-2 text-sm leading-5 empty:hidden">
        <LegalLinks preview={preview} privacyClassName="text-grayscale-800" />
      </div>
    </ReferenceDialog> : null}
    {modal === "logout" ? <ReferenceDialog
      variant="notice"
      title="정말 로그아웃할까요?"
      titleClassName="text-[#343a40]!"
      panelClassName="rounded-[20px]! inset-ring inset-ring-grayscale-200 [&>button]:text-grayscale-700 [&>div:last-child]:gap-2"
      footerGap={48}
      onClose={() => setModal(null)}
      footer={<>
        <button type="button" className="bg-grayscale-50 text-grayscale-600" onClick={() => {
          if (preview) { window.location.href = "/preview/home"; return; }
          void logout().then(() => router.push("/")).catch(() => setError("로그아웃에 실패했어요. 다시 시도해 주세요."));
        }}>로그아웃하기</button>
        <ActionButton onClick={() => setModal(null)}>취소</ActionButton>
      </>}
    >
      안전하게 로그아웃한 뒤, 첫 화면으로 돌아갈게요.
      {error ? <p role="alert" className="mt-3 text-danger">{error}</p> : null}
    </ReferenceDialog> : null}
    {modal === "complete" && (preview || !authentication) && (
      <ReferenceDialog
        variant="notice"
        icon="check_circle"
        title="탈퇴완료!"
        titleClassName="text-[#343a40]!"
        panelClassName="rounded-[20px]! inset-ring inset-ring-grayscale-200 [&>button]:text-grayscale-700"
        footerGap={48}
        onClose={closeCompletion}
        footer={<ActionButton className="pb-2.5" onClick={closeCompletion}>확인</ActionButton>}
      >
        <p className="relative top-px">
          회원 탈퇴가 완료되었어요.<br />
          더 나은 서비스로 다시 만나뵐 수 있도록 노력할게요.
        </p>
      </ReferenceDialog>
    )}
  </>;
}
