"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { beginGoogleAuthentication } from "@/data/auth/client";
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

type HandoffState = "checking" | "ready" | "no-fragment" | "failed";

export function CompanyInvitationAcceptance() {
  const { authentication, logout, refreshAuthentication, status } = useAuthSession();
  const fragmentStarted = useRef(false);
  const resumeStarted = useRef(false);
  const [handoffState, setHandoffState] = useState<HandoffState>("checking");
  const [invitation, setInvitation] = useState<CompanyInvitationPreviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [emailMismatch, setEmailMismatch] = useState(false);
  const [action, setAction] = useState<"accept" | "decline" | null>(null);
  const [switchingAccount, setSwitchingAccount] = useState(false);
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

  async function switchGoogleAccount() {
    if (switchingAccount) return;
    setSwitchingAccount(true);
    setError(null);
    try {
      // 초대 handoff cookie는 유지하고 Mate 로그인 세션만 끝낸 뒤 같은 고정 경로로 다시 인증한다.
      await logout();
      beginGoogleAuthentication("/auth/company/invitations");
    } catch {
      setError("로그아웃하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      setSwitchingAccount(false);
    }
  }

  async function decide(kind: "accept" | "decline") {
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
    return (
      <CenteredState label={terminal === "accepted" ? "회사 초대를 수락했습니다." : "회사 초대를 거절했습니다."}>
        <Button onClick={() => window.location.assign(terminal === "accepted" ? "/my/team" : "/bids")} size="lg">
          {terminal === "accepted" ? "팀원 화면으로" : "입찰공고 보러가기"}
        </Button>
      </CenteredState>
    );
  }

  if (handoffState === "checking" || status === "loading") {
    return <CenteredState label="초대 링크를 안전하게 확인하고 있어요." loading />;
  }
  if (handoffState === "failed") {
    return (
      <CenteredState label={error ?? "유효하지 않거나 이미 처리된 링크입니다."}>
        {emailMismatch && status === "authenticated" ? (
          <Button disabled={switchingAccount} onClick={() => void switchGoogleAccount()} size="lg">
            {switchingAccount ? "계정 전환 중" : "다른 Google 계정으로 로그인"}
          </Button>
        ) : null}
      </CenteredState>
    );
  }

  if (status !== "authenticated" || !authentication) {
    if (handoffState !== "ready") return <CenteredState label="유효하지 않거나 이미 처리된 링크입니다." />;
    return (
      <CenteredState label="초대받은 Google 계정으로 로그인한 뒤 초대 내용을 확인해 주세요.">
        <Button onClick={() => beginGoogleAuthentication("/auth/company/invitations")} size="lg">Google로 로그인</Button>
      </CenteredState>
    );
  }

  if (!invitation) return <CenteredState label={error ?? "초대 내용을 다시 확인하고 있어요."} loading={!error} />;
  if (invitation.emailMatched === false) {
    return (
      <CenteredState label="현재 Google 확인 이메일이 초대받은 이메일과 다릅니다. 초대받은 Google 계정으로 다시 로그인해 주세요.">
        <Button disabled={switchingAccount} onClick={() => void switchGoogleAccount()} size="lg">
          {switchingAccount ? "계정 전환 중" : "다른 Google 계정으로 로그인"}
        </Button>
      </CenteredState>
    );
  }
  if (!invitation.canAccept) {
    return <CenteredState label="현재 계정으로 이 초대를 처리할 수 없습니다. 소속 상태를 확인해 주세요." />;
  }

  return (
    <section className="w-full max-w-[640px] rounded-2xl border border-grayscale-100 bg-white p-8 shadow-[var(--shadow-floating)]">
      <h1 className="type-heading-5 text-grayscale-900">회사 초대 확인</h1>
      <p className="mt-3 type-body-8 text-grayscale-600">초대 내용을 확인한 뒤 수락하거나 거절할 수 있어요.</p>

      <dl className="mt-7 grid grid-cols-2 gap-x-8 gap-y-5 rounded-xl bg-grayscale-50 p-6">
        <Information label="회사" value={invitation.companyName} />
        <Information label="이름" value={invitation.inviteeDisplayName} />
        <Information label="직급" value={invitation.representative ? "대표자" : invitation.position?.name ?? "미지정"} />
        <Information label="역할" value={roleLabel(invitation.role)} />
        <Information label="만료" value={formatDateTime(invitation.expiresAt)} />
        <Information className="col-span-2" label="메시지" value={invitation.message ?? "남긴 메시지가 없습니다."} />
      </dl>

      {error ? <p aria-live="polite" className="mt-5 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">{error}</p> : null}
      <div className="mt-7 grid grid-cols-2 gap-3">
        <Button disabled={action !== null} onClick={() => void decide("decline")} size="lg" variant="secondary">{action === "decline" ? "거절 중" : "초대 거절"}</Button>
        <Button disabled={action !== null} onClick={() => void decide("accept")} size="lg">{action === "accept" ? "수락 중" : "초대 수락"}</Button>
      </div>
    </section>
  );
}

function recipientErrorMessage(error: unknown): string {
  if (!(error instanceof CompanyInvitationApiError)) return "초대 내용을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  const code = error.code ?? "";
  if (code === "CI006" || code.includes("EMAIL")) return "현재 Google 확인 이메일이 초대받은 이메일과 다릅니다. 초대받은 Google 계정으로 다시 로그인해 주세요.";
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

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function Information({ className = "", label, value }: { readonly className?: string; readonly label: string; readonly value: string }) {
  return <div className={className}><dt className="type-body-8 text-grayscale-500">{label}</dt><dd className="mt-1 whitespace-pre-wrap type-body-6 text-grayscale-800">{value}</dd></div>;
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
