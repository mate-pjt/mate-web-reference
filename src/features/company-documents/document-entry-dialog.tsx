"use client";

import type { ReactNode } from "react";
import Image from "@/components/ui/figma-image";
import { ButtonLink } from "@/components/ui/button";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { RegistrationUpload } from "@/features/reference-preview/figma-company-steps";
import { OnboardingButton } from "@/features/reference-preview/figma-onboarding-ui";
import { formatCompanyDocumentSize } from "./company-document-presentation";

export function DocumentEntryPicker({ file, notice, onSelect, onUpload, onClose }: {
  file: File | null;
  notice: string | null;
  onSelect: (file: File | null) => void;
  onUpload: () => void;
  onClose: () => void;
}) {
  return (
    <ReferenceDialog title="" variant="form" wide onClose={onClose}
      panelClassName="rounded-b-2xl! [&>div:last-child>button]:pb-px [&_div:has(>input[type=file])_p]:relative [&_div:has(>input[type=file])_p]:top-px"
      footer={<>
        <OnboardingButton secondary onClick={onClose}>닫기</OnboardingButton>
        <OnboardingButton disabled={!file} onClick={onUpload}>업로드하기</OnboardingButton>
      </>}
    >
      {notice && <p className="mb-3 text-sm" role="status">{notice}</p>}
      <RegistrationUpload
        dialog="initial"
        filename={file?.name ?? ""}
        fileSize={file ? formatCompanyDocumentSize(file.size).replace(" ", "") : ""}
        onFile={onSelect}
        onRemove={() => onSelect(null)}
      />
    </ReferenceDialog>
  );
}

export function DocumentEntryNotice({ title, children, primaryLabel = "다시 업로드하기", onPrimary, onClose }: {
  title: string;
  children: ReactNode;
  primaryLabel?: string;
  onPrimary: () => void;
  onClose: () => void;
}) {
  return (
    <ReferenceDialog variant="notice" icon="warning" title={title} onClose={onClose}
      titleClassName="text-[#343a40]!"
      footerGap={48}
      panelClassName="[&>div:last-child]:gap-2"
      footer={<>
        <OnboardingButton secondary onClick={onClose}>닫기</OnboardingButton>
        <OnboardingButton className="pb-px" onClick={onPrimary}>{primaryLabel}</OnboardingButton>
      </>}
    >
      <span role="alert" className="relative top-px">{children}</span>
    </ReferenceDialog>
  );
}

export function DocumentEntryProgress({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <ReferenceDialog variant="flow" title="" onClose={onClose}
      panelClassName="bg-transparent! p-0! rounded-none! [&>button]:sr-only"
    >
      <div role="status" className="text-center text-white">
        <Image src="/icon/figma/search-company.png" unoptimized width={120} height={120} alt="" className="mx-auto" />
        <h2 className="mt-4 text-xl font-bold leading-7">{title}</h2>
      </div>
    </ReferenceDialog>
  );
}

export function DocumentEntryStage({ children, onClose, offsetY = 0, performanceLookupFailed }: {
  children: ReactNode;
  onClose: () => void;
  offsetY?: number;
  performanceLookupFailed?: boolean;
}) {
  const performanceLayout = performanceLookupFailed
    ? "[@media(min-height:800px)]:[&:has([data-registration-performance=summary])]:translate-y-[57px]"
    : "[&_[data-registration-performance=certifications]]:top-0!";
  return (
    <ReferenceDialog
      title=""
      variant="flow"
      offsetY={offsetY}
      onClose={onClose}
      panelClassName={`${performanceLayout} [&:not(:has([data-registration-performance]))]:pr-6! [&:has([data-registration-step])>button]:hidden [&_[data-business-number-confirm]_dl]:translate-y-px [&:not(:has([data-registration-performance]))_[data-onboarding-step-back]]:translate-y-px [&_[data-business-number-confirm]_[data-registration-scroll]]:min-h-[452px] [&_[data-onboarding-step-title]]:text-xl [&_[data-onboarding-step-title]]:leading-7`}
    >
      <div data-company-entry="documents">{children}</div>
    </ReferenceDialog>
  );
}

export function DocumentEntryExit({ onLeave, onStay }: { onLeave?: () => void; onStay: () => void }) {
  return (
    <ReferenceDialog
      variant="notice"
      title="잠시만요, 금방 끝나요!"
      footerGap={48}
      panelClassName="[&>div:last-child]:gap-2 [&>div:last-child>*]:pt-0 [&>div:last-child>*]:pb-px"
      onClose={onStay}
      footer={<>
        {onLeave
          ? <OnboardingButton secondary onClick={onLeave}>돌아가기</OnboardingButton>
          : <ButtonLink href="/auth/company/register" size="lg" variant="gray">돌아가기</ButtonLink>}
        <OnboardingButton onClick={onStay}>계속 진행하기</OnboardingButton>
      </>}
    >
      <span className="relative top-px">조회하거나, 입력하신 정보는 저장되지않아요!<br />그래도 나갈까요?</span>
    </ReferenceDialog>
  );
}

export function DocumentEntrySuccess({ onClose }: { onClose: () => void }) {
  return (
    <ReferenceDialog variant="notice" icon="check_circle" title="회사 등록이 완료되었어요!" onClose={onClose}
      titleClassName="text-[#343a40]!" footerGap={48}
      footer={<OnboardingButton className="pb-px" onClick={onClose}>확인</OnboardingButton>}
    >
      서류 첨부와 함께 회사 등록이<br />한 번에 완료되었어요.
    </ReferenceDialog>
  );
}
