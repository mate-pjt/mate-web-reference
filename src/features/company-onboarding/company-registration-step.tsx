import type { ReactNode } from "react";
import Image from "@/components/ui/figma-image";
import { OnboardingStepBack } from "./onboarding-step-back";

export function documentUploadCopy({ myPage, attached, invalid }: {
  myPage: boolean;
  attached: boolean;
  invalid: boolean;
}) {
  const ending = !myPage || invalid ? "올려주세요!" : attached ? "올려 주세요." : "올려주세요.";
  return {
    hint: `최근 30일 이내에 정부24에서 발급받은 사업자등록증명서를 ${ending}`,
    select: myPage && !invalid ? "클릭하여 선택해 주세요!" : "클릭하여 선택해주세요!",
  };
}

export function CompanyDocumentProgress({ phase, companyName }: {
  phase: "uploading" | "scanning" | "checking";
  companyName?: string;
}) {
  const title = phase === "uploading" ? "사업자등록증명서 업로드 중..."
    : phase === "scanning" ? "사업자등록증명서 텍스트 스캔 중..."
    : "회사 정보 확인 중...";
  const name = phase === "checking" ? companyName : undefined;
  return <div data-document-processing className="-translate-y-5 text-center" role="status">
    <Image src="/icon/figma/search-company.png" unoptimized loading="eager" width={80} height={80} alt="" className="mx-auto" />
    {/* 긴 회사명은 말줄임으로 줄여 안내를 한 줄로 유지한다. */}
    <h2 className="mt-4 flex justify-center whitespace-nowrap text-xl font-bold leading-7 text-[#343a40]">
      {name ? <span className="overflow-hidden text-ellipsis whitespace-pre" title={name}>{`${name} `}</span> : null}<span className="shrink-0">{title}</span>
    </h2>
  </div>;
}

/** My-page registration keeps its actions visible while the form scrolls. */
export function CompanyRegistrationStep({ title, children, actions, onBack, back, disabled = false, bodyHeight = 621 }: {
  title: ReactNode;
  children: ReactNode;
  actions: ReactNode;
  disabled?: boolean;
  bodyHeight?: 620 | 621;
} & ({ onBack: () => void; back?: never } | { back: ReactNode; onBack?: never })) {
  return <div data-registration-step>
    {onBack ? <OnboardingStepBack onBack={onBack} disabled={disabled} /> : <div data-onboarding-step-back className="mb-6 [[data-company-entry=my]_&]:mb-8">{back}</div>}
    <div className="relative">
      <div data-registration-scroll className={`${bodyHeight === 620 ? "[[data-company-entry=my]_&]:h-[620px]" : "[[data-company-entry=my]_&]:h-[621px]"} [[data-company-entry=my]_&]:overflow-y-auto [[data-company-entry=my]_&]:pb-[90px] [[data-company-entry=my]_&]:scrollbar-none`}>
        <h2 data-onboarding-step-title className="text-2xl font-bold leading-[34px] text-grayscale-800">{title}</h2>
        <div className="mt-6">{children}</div>
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[90px] bg-[linear-gradient(180deg,transparent_0%,white_75.556%)] [[data-company-entry=my]_&]:block" />
    </div>
    <div data-registration-actions className="mt-[30px] [[data-company-entry=my]_&]:mt-0 [&_button]:rounded-2xl! [&_button]:text-lg [&_button]:font-bold [&_button]:leading-[25px]">{actions}</div>
  </div>;
}

export function SignupAttachmentStep({ title, back, children, actions }: {
  title: ReactNode;
  back: ReactNode;
  children: ReactNode;
  actions: ReactNode;
}) {
  return <div data-signup-attachment>
    <div data-onboarding-step-back className="mb-2.5 flex h-6 justify-end">{back}</div>
    <h2 data-onboarding-step-title className="text-xl font-bold leading-7 text-[#343a40]">{title}</h2>
    <div className="mt-6">{children}</div>
    <div className="mt-12 [&_button]:rounded-2xl! [&_button]:text-lg [&_button]:font-bold [&_button]:leading-[25px]">{actions}</div>
  </div>;
}
