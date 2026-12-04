"use client";
import { StrokeLeftArrowIcon } from "@/components/icons";

export function OnboardingStepBack({ onBack, disabled = false }: { onBack: () => void; disabled?: boolean }) {
  return <button data-onboarding-step-back className="mb-6 flex h-[22px] items-center gap-2 text-base font-medium leading-[22px] text-grayscale-600 hover:text-grayscale-800 disabled:opacity-40 [[data-company-entry=my]_[data-registration-step]_&]:mb-8" disabled={disabled} onClick={onBack} type="button"><StrokeLeftArrowIcon aria-hidden className="size-4" />뒤로가기</button>;
}
