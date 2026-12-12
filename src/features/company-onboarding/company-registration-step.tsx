import type { ReactNode } from "react";
import { OnboardingStepBack } from "./onboarding-step-back";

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
        <h2 data-onboarding-step-title className="text-2xl font-bold leading-[34px] text-grayscale-900">{title}</h2>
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
