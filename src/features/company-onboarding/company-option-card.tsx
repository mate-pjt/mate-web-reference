"use client";

import Link from "@/components/ui/fixture-link";
import Image from "@/components/ui/figma-image";
import { showOnboardingWelcome } from "@/features/auth/onboarding-welcome";

export function CompanyOptionCard({ description, href, iconSrc, recommended = false, title }: {
  readonly description: string;
  readonly href: string;
  readonly iconSrc: string;
  readonly recommended?: boolean;
  readonly title: string;
}) {
  return <Link data-company-choice className="group flex h-[234px] flex-col items-center rounded-3xl bg-grayscale-50 px-4 py-6 text-center text-[#343a40] transition-colors hover:bg-[#343a40] hover:text-white [[data-company-entry=my]_[data-company-start]_&]:hover:bg-grayscale-50 [[data-company-entry=my]_[data-company-start]_&]:hover:text-[#343a40] focus-visible:ring-2 focus-visible:ring-primary-400 [[data-company-entry=my]_&]:h-[273px] [[data-company-entry=my]_&]:py-8" href={href} onClick={event => { if (href === "/bids" && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) showOnboardingWelcome(); }}>
    <span className={`h-7 shrink-0 rounded-md bg-primary-50 px-2 py-1 text-sm font-semibold leading-5 text-primary-400 ${recommended ? "" : "invisible"}`}>메이트 추천</span>
    <Image unoptimized aria-hidden alt="" height={64} src={iconSrc} width={64} className="mt-2 size-16 [[data-company-entry=my]_&]:size-20" />
    <strong className="mt-4 whitespace-nowrap text-base font-bold leading-[22px] [[data-company-entry=my]_&]:text-lg [[data-company-entry=my]_&]:leading-[25px]">{title}</strong>
    <span className="mt-2 whitespace-pre-line text-sm font-medium leading-5 text-grayscale-600 [[data-company-entry=my]_&]:text-base [[data-company-entry=my]_&]:leading-[22px]">{description}</span>
  </Link>;
}
