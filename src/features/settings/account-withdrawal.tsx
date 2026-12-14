"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { FigmaToast } from "@/components/ui/figma-page";
import Link from "@/components/ui/fixture-link";
import { WithdrawalConfirmPopup } from "@/components/ui/popup";
import type { AccountWithdrawalConfirmation } from "@/data/auth/api-types";
import { AuthApiError } from "@/data/auth/client";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

type Step = "withdraw" | "agreed" | "confirmed" | "stay";

const previewStates = new Map<string, Step>([
  ["3139:53195", "withdraw"],
  ["3139:56044", "agreed"],
  ["3139:53295", "confirmed"],
  ["3139:53395", "stay"],
]);

const UNKNOWN_RESULT = "탈퇴 결과를 확인하지 못했어요. 새로고침 후 계정 상태를 다시 확인해 주세요.";

function withdrawalError(error: unknown) {
  if (error instanceof AuthApiError) {
    if (error.status === 401) return "로그인 정보를 확인할 수 없어요. 다시 로그인해 주세요.";
    if (error.status === 403) return "탈퇴 요청을 처리할 권한이 없어요.";
    if (error.status === 400 && error.code === "C001") return "동의 여부와 확인 문구를 다시 확인해 주세요.";
    if (error.status === 409) {
      if (error.code === "C007") return "로그인 처리와 겹쳐 탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요.";
      if (error.code === "CM006") {
        return <>회사의 마지막 관리자예요. 다른 팀원에게 관리자 권한을 넘긴 후 탈퇴해 주세요.{" "}
          <Link href="/my/team" className="underline">팀원 관리로 이동</Link></>;
      }
      if (error.code === "CM002") return "회사 소속 상태가 바뀌었어요. 새로고침 후 다시 확인해 주세요.";
      if (error.code === "COMPANY_MERGE_COMPANY_CHANGE_LOCKED") return "회사 통합 검토가 끝난 후 탈퇴해 주세요.";
    }
  }
  return UNKNOWN_RESULT;
}

export function AccountWithdrawal({ preview, frameId, onComplete, onSessionEnded }: {
  preview: boolean;
  frameId?: string;
  onComplete: () => void;
  onSessionEnded: (message: string) => void;
}) {
  const { authentication, withdrawAccount } = useAuthSession();
  const [step, setStep] = useState<Step | null>(() => preview && frameId ? previewStates.get(frameId) ?? null : null);
  const [error, setError] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    if (step !== "stay" || preview) return;
    const timer = setTimeout(() => setStep(null), 5000);
    return () => clearTimeout(timer);
  }, [step, preview]);

  async function confirm(input: AccountWithdrawalConfirmation) {
    if (pending.current) return;
    if (preview) {
      setStep(null);
      onComplete();
      return;
    }
    if (!authentication) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await withdrawAccount(input);
      if (result === true) onComplete();
      else if (result === false) setStep(null);
      else onSessionEnded(result === "expired"
        ? "탈퇴 요청 중 로그인이 만료됐어요. 다시 로그인해 주세요."
        : UNKNOWN_RESULT);
    } catch (cause) {
      setError(withdrawalError(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <>
    <button
      type="button"
      disabled={!preview && !authentication}
      className="relative top-px shrink-0 px-4 py-2 text-base font-semibold leading-[22px] disabled:opacity-50"
      onClick={() => { setError(null); setStep("withdraw"); }}
    >
      탈퇴하기
    </button>
    {step === "stay" ? (
      <FigmaToast icon="heart_color" className="w-[355px] max-w-[calc(100vw-32px)] bg-[#212529]! sm:-translate-x-[178px]!">
        <span className="relative top-px">메이트와 다시 함께해주셔서 감사드려요!</span>
      </FigmaToast>
    ) : step && (
      <WithdrawalConfirmPopup
        dialog
        busy={busy}
        error={error}
        defaultChecked={step !== "withdraw"}
        defaultConfirmation={step === "confirmed" ? "확인했어요" : ""}
        onClose={() => { if (!pending.current) setStep(null); }}
        onCancel={() => { if (!pending.current) setStep("stay"); }}
        onConfirm={confirm}
      />
    )}
  </>;
}
