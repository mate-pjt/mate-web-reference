"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { StrokeLeftArrowIcon } from "@/components/icons";
import { formatCompanyDate } from "@/data/shared/company-date";
import { beginSocialAuthentication, type SocialAuthProvider } from "@/data/auth/client";
import type { CompanyInvitationPreviewResponse } from "@/data/company-invitations/api-types";
import {
  acceptCompanyInvitation,
  CompanyInvitationApiError,
  declineCompanyInvitation,
  previewCompanyInvitation,
  resumeCompanyInvitation,
} from "@/data/company-invitations/client";
import { takeInvitationTokenFromFragment } from "@/data/company-invitations/fragment-token";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { SocialLoginButtons } from "@/features/auth/social-login-buttons";
import { useRouter } from "@/lib/fixture-aware-router";

type InvitationAction = "accept" | "decline";
type HandoffState = "checking" | "ready" | "no-fragment" | "failed";
const INVITATION_PATH = "/auth/company/invitations";
const LOGOUT_FAILED = "로그아웃하지 못했습니다. 잠시 후 다시 시도해 주세요.";

export function CompanyInvitationAcceptance() {
  const router = useRouter();
  const { authentication, logout, refreshAuthentication, status } = useAuthSession();
  const fragmentStarted = useRef(false);
  const resumeStarted = useRef(false);
  const [handoffState, setHandoffState] = useState<HandoffState>("checking");
  const [invitation, setInvitation] = useState<CompanyInvitationPreviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [emailMismatch, setEmailMismatch] = useState(false);
  const [action, setAction] = useState<InvitationAction | null>(null);
  const [switchingTo, setSwitchingTo] = useState<SocialAuthProvider | null>(null);
  const [terminal, setTerminal] = useState<"accepted" | "declined" | null>(null);

  useEffect(() => {
    if (fragmentStarted.current) return;
    fragmentStarted.current = true;
    const fragment = takeInvitationTokenFromFragment(window.location, window.history);
    if (fragment.kind === "MISSING") {
      void Promise.resolve().then(() => setHandoffState("no-fragment"));
      return;
    }
    void previewCompanyInvitation(fragment.token)
      .then((preview) => {
        setInvitation(preview);
        setHandoffState("ready");
      })
      .catch((cause) => {
        setError(recipientErrorMessage(cause));
        setHandoffState("failed");
      });
  }, []);

  const resume = useCallback(async () => {
    if (!authentication) return;
    setError(null);
    setEmailMismatch(false);
    try {
      const resumed = await resumeCompanyInvitation(authentication.accessToken);
      setInvitation(resumed);
      setHandoffState("ready");
    } catch (cause) {
      setEmailMismatch(isEmailMismatch(cause));
      setError(recipientErrorMessage(cause));
      setHandoffState("failed");
    }
  }, [authentication]);

  useEffect(() => {
    if (status !== "authenticated" || !authentication || resumeStarted.current) return;
    if (handoffState === "checking") return;
    resumeStarted.current = true;
    void resumeCompanyInvitation(authentication.accessToken)
      .then((resumed) => {
        setInvitation(resumed);
        setHandoffState("ready");
      })
      .catch((cause) => {
        setEmailMismatch(isEmailMismatch(cause));
        setError(recipientErrorMessage(cause));
        setHandoffState("failed");
      });
  }, [authentication, handoffState, status]);

  useEffect(() => {
    // 로그인 화면에서 뒤로 돌아오면 브라우저가 잠긴 화면을 그대로 되살린다. 다시 고를 수 있게 잠금을 푼다.
    const unlock = (event: PageTransitionEvent) => { if (event.persisted) setSwitchingTo(null); };
    window.addEventListener("pageshow", unlock);
    return () => window.removeEventListener("pageshow", unlock);
  }, []);

  async function switchAccount(provider: SocialAuthProvider) {
    if (switchingTo) return;
    setSwitchingTo(provider);
    setError(null);
    try {
      // 초대 handoff cookie는 유지하고 Mate 로그인 세션만 끝낸 뒤 같은 고정 경로로 다시 인증한다.
      await logout();
      beginSocialAuthentication(provider, INVITATION_PATH);
    } catch {
      setError(LOGOUT_FAILED);
      setSwitchingTo(null);
    }
  }

  async function decide(kind: InvitationAction) {
    if (!authentication || !invitation || action) return;
    setAction(kind);
    setError(null);
    try {
      if (kind === "accept") {
        await acceptCompanyInvitation(authentication.accessToken, invitation.version);
        try {
          await refreshAuthentication();
        } catch {
          // 수락은 이미 끝났다. 팀원 화면을 새로 열 때 최신 회사 소속을 다시 불러온다.
        }
        setTerminal("accepted");
      } else {
        await declineCompanyInvitation(authentication.accessToken, invitation.version);
        setTerminal("declined");
      }
    } catch (cause) {
      setError(recipientErrorMessage(cause));
      if (cause instanceof CompanyInvitationApiError && cause.status === 409) {
        resumeStarted.current = false;
        await resume();
      }
    } finally {
      setAction(null);
    }
  }

  if (terminal) {
    if (terminal === "accepted") return (
      <InvitationResult state="accepted" companyName={invitation?.companyName}>
        <Button className="h-16 w-full rounded-2xl text-lg font-bold leading-[25px]" onClick={() => router.replace("/my/team")} size="lg">팀원 화면으로 이동하기</Button>
      </InvitationResult>
    );
    return (
      <InvitationResult state="declined">
        <Button onClick={() => router.replace("/bids")} size="lg">
          입찰공고 보러가기
        </Button>
      </InvitationResult>
    );
  }

  if (handoffState === "checking" || status === "loading") {
    return <CenteredState label="초대 링크를 안전하게 확인하고 있어요." loading />;
  }
  const logoutFailed = error === LOGOUT_FAILED;
  const mismatch = <InvitationResult state="wrong-account" onSwitch={switchAccount}
    switchingTo={switchingTo} error={logoutFailed ? error : null} />;
  // 로그아웃은 서버 응답보다 먼저 비로그인 상태로 바꾼다. 로그인 화면으로 떠날 때까지 두 버튼을 잠근 같은 화면을 유지하고,
  // 로그아웃에 실패하면 이유를 보여 주고 같은 버튼으로 다시 시도하게 한다.
  if (switchingTo || logoutFailed) return mismatch;
  if (handoffState === "failed" && !emailMismatch) {
    return <CenteredState label={error ?? "유효하지 않거나 이미 처리된 링크입니다."} />;
  }

  if (status !== "authenticated" || !authentication) {
    if (handoffState === "no-fragment") return <CenteredState label="유효하지 않거나 이미 처리된 링크입니다." />;
    // 초대는 유효하지만 계정이 달라 로그아웃한 뒤에도 여기서 다시 로그인할 방법을 고른다.
    return (
      <CenteredState label="초대받은 이메일의 Google 또는 네이버 계정으로 로그인한 뒤 초대 내용을 확인해 주세요.">
        <div className="mx-auto max-w-[372px]"><SocialLoginButtons onStart={(provider) => beginSocialAuthentication(provider, INVITATION_PATH)} /></div>
      </CenteredState>
    );
  }

  if (emailMismatch) return mismatch;
  if (!invitation) return <CenteredState label={error ?? "초대 내용을 다시 확인하고 있어요."} loading={!error} />;
  if (invitation.emailMatched === false) return mismatch;
  if (!invitation.canAccept) {
    return <CenteredState label="현재 계정으로 이 초대를 처리할 수 없습니다. 소속 상태를 확인해 주세요." />;
  }

  return <InvitationDetails invitation={invitation} action={action} error={error} onDecide={decide}
    back={<Link href="/auth/company" className="flex h-[22px] w-fit items-center gap-2 text-base font-medium leading-[22px] text-grayscale-600"><StrokeLeftArrowIcon className="size-4" />뒤로가기</Link>} />;
}

export function InvitationDetails({ invitation, back, action, error, onDecide }: {
  readonly invitation: Pick<CompanyInvitationPreviewResponse, "companyName" | "inviteeDisplayName" | "representative" | "position" | "role" | "expiresAt" | "message">;
  readonly back: React.ReactNode;
  readonly action: InvitationAction | null;
  readonly error?: string | null;
  readonly onDecide: (kind: InvitationAction) => void;
}) {
  return (
    <section className="w-full max-w-[640px] rounded-[20px] bg-white p-6 shadow-[inset_0_0_0_1px_var(--color-grayscale-200)]">
      <div className="mb-6">{back}</div>
      <h1 className="text-xl font-bold leading-7 text-[#343a40]">{invitation.companyName}에서<br />보낸 초대가 도착했어요!</h1>

      <dl className="mt-6 -mr-0.5 grid grid-cols-2 gap-4 rounded-2xl bg-grayscale-50 p-4">
        <Information label="이름" value={invitation.inviteeDisplayName} />
        <Information label="직급" value={invitation.representative ? "대표자" : invitation.position?.name ?? "미지정"} />
        <Information label="역할" value={roleLabel(invitation.role)} />
        <Information label="만료" value={formatCompanyDate(invitation.expiresAt).replaceAll("-", ".")} />
        {invitation.message ? <Information className="col-span-2" label="메시지" value={invitation.message} /> : null}
      </dl>

      {error ? <p aria-live="polite" className="mt-5 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">{error}</p> : null}
      <div className="mt-12 grid grid-cols-2 gap-2">
        <Button className="h-16 rounded-2xl bg-grayscale-50 text-lg font-bold leading-[25px] text-grayscale-600" disabled={action !== null} onClick={() => onDecide("decline")} size="lg" variant="gray">{action === "decline" ? "거절 중" : "초대 거절하기"}</Button>
        <Button className="h-16 rounded-2xl text-lg font-bold leading-[25px]" disabled={action !== null} onClick={() => onDecide("accept")} size="lg">{action === "accept" ? "수락 중" : "초대 수락하기"}</Button>
      </div>
    </section>
  );
}

function recipientErrorMessage(error: unknown): string {
  if (!(error instanceof CompanyInvitationApiError)) return "초대 내용을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  const code = error.code ?? "";
  if (code === "CI006" || code.includes("EMAIL")) return "로그인한 계정의 이메일이 초대받은 이메일과 다릅니다. 초대받은 이메일의 Google 또는 네이버 계정으로 다시 로그인해 주세요.";
  if (code.includes("MEMBERSHIP") || code.includes("ALREADY_BELONG")) return "이미 다른 회사에 소속되어 있어 이 초대를 수락할 수 없습니다.";
  if (code.includes("EXPIRED")) return "초대 링크가 만료되었습니다. 초대한 회사에 재발송을 요청해 주세요.";
  if (error.status === 409) return "초대 내용이 변경되었습니다. 최신 내용을 다시 확인해 주세요.";
  if (code === "CI005" || code === "CI012" || error.status === 404 || error.status === 410) return "유효하지 않거나 이미 처리된 링크입니다.";
  return error.message;
}

function isEmailMismatch(error: unknown): boolean {
  if (!(error instanceof CompanyInvitationApiError)) return false;
  const code = error.code ?? "";
  return code === "CI006" || code.includes("EMAIL");
}

function roleLabel(role: "VIEWER" | "AGENT" | "ADMIN"): string {
  return { VIEWER: "뷰어", AGENT: "대리인", ADMIN: "관리자" }[role];
}

function Information({ className = "", label, value }: { readonly className?: string; readonly label: string; readonly value: string }) {
  return <div className={className}><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 whitespace-pre-wrap text-base font-semibold leading-[22px] text-[#343a40]">{value}</dd></div>;
}

type InvitationResultProps =
  | { state: "wrong-account"; onSwitch: (provider: SocialAuthProvider) => void; switchingTo?: SocialAuthProvider | null; error?: string | null }
  | { state: "accepted"; companyName: string | undefined; children: React.ReactNode }
  | { state: "declined"; children: React.ReactNode };

export function InvitationResult(props: InvitationResultProps) {
  if (props.state === "declined") return <CenteredState label="회사 초대를 거절했습니다.">{props.children}</CenteredState>;
  const accepted = props.state === "accepted";
  return <section className="w-full max-w-[420px] rounded-[20px] bg-white p-6 text-center shadow-[inset_0_0_0_1px_var(--color-grayscale-200)]">
    <Image unoptimized loading="eager" src={accepted ? "/icon/figma/confetti.png" : "/icon/figma/user-sad.png"} width={80} height={80} alt="" className="mx-auto" />
    <h1 className="mt-4 text-xl font-bold leading-7 text-[#343a40]">{accepted ? <>{props.companyName} 팀에<br />합류했어요!</> : "초대받은 계정이 아니에요!"}</h1>
    <p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">{accepted ? "새로운 팀에 오신 걸 환영해요!" : "초대받은 이메일 계정으로 다시 로그인해 주세요."}</p>
    {!accepted && props.error ? <p className="mt-4 text-sm text-danger" role="alert">{props.error}</p> : null}
    <div className="mt-12">{accepted ? props.children : <SocialLoginButtons leaving={props.switchingTo} onStart={props.onSwitch} />}</div>
  </section>;
}

function CenteredState({ children, label, loading = false }: { readonly children?: React.ReactNode; readonly label: string; readonly loading?: boolean }) {
  return (
    <section className="w-full max-w-[560px] rounded-2xl border border-grayscale-100 bg-white px-8 py-12 text-center shadow-[var(--shadow-floating)]">
      {loading ? <span aria-hidden className="mx-auto mb-5 block size-9 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" /> : null}
      <p className="type-body-6 text-grayscale-700">{label}</p>
      {children ? <div className="mt-6">{children}</div> : null}
    </section>
  );
}
