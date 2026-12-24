"use client";

import { FigmaToast } from "@/components/ui/figma-page";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { OnboardingButton } from "@/features/reference-preview/figma-onboarding-ui";
import { revokedMessage } from "./document-deletion";

export function DocumentDeletionDialog({ verificationEvidence, busy, error, onClose, onRemove }: {
  verificationEvidence: boolean;
  busy?: boolean;
  error?: string;
  onClose: () => void;
  onRemove: () => void;
}) {
  return (
    <ReferenceDialog
      variant="notice"
      icon="warning"
      title="올리신 서류를 지울까요?"
      titleClassName="text-[#343a40]!"
      onClose={onClose}
      footerGap={48}
      panelClassName="[&>div:last-child]:gap-2"
      footer={<>
        <OnboardingButton secondary disabled={busy} onClick={onRemove}>{busy ? "지우는 중…" : "지우기"}</OnboardingButton>
        <OnboardingButton className="pb-px" disabled={busy} onClick={onClose}>유지하기</OnboardingButton>
      </>}
    >
      <span className="relative top-px">
        {verificationEvidence
          ? <>서류를 지워도 입력한 정보는 유지되지만,<br />미인증 상태로 바뀌어요.</>
          : <>서류를 지워도 입력한 정보는 유지돼요.<br />삭제한 서류는 서류함에서 볼 수 없어요.</>}
      </span>
      {error && <p className="mt-3 text-danger" role="alert">{error}</p>}
    </ReferenceDialog>
  );
}

export function DocumentDeletionToast({ message }: { message: string }) {
  const revoked = message === revokedMessage;
  return (
    <FigmaToast className={revoked ? "h-auto! min-h-14 w-[375px] max-w-[calc(100vw-32px)] bg-[#212529]! py-2.5 sm:-translate-x-[188px]!" : ""}>
      <span className={revoked ? "min-w-0 flex-1 text-center leading-[25px]" : "relative top-px"}>{message}</span>
    </FigmaToast>
  );
}
