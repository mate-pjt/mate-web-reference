"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import Link from "@/components/ui/fixture-link";
import Image from "@/components/ui/figma-image";
import { showOnboardingWelcome } from "@/features/auth/onboarding-welcome";

export function CompanyOptionCard({ description, href, iconSrc, recommended = false, title, method }: {
  readonly description: string;
  readonly href: string;
  readonly iconSrc: string;
  readonly recommended?: boolean;
  readonly title: string;
  readonly method?: {
    readonly highlighted: boolean;
    readonly onMouseEnter: () => void;
    readonly onMouseLeave: () => void;
    readonly onFocus: () => void;
    readonly onBlur: () => void;
    readonly onChoose?: () => void;
  };
}) {
  const content = <>
    <span className={`h-7 shrink-0 rounded-md bg-primary-50 px-2 py-1 text-sm font-semibold leading-5 text-primary-400 ${recommended ? "" : "invisible"}`}>메이트 추천</span>
    <Image unoptimized aria-hidden alt="" height={64} src={iconSrc} width={64} className="mt-2 size-16 [[data-company-entry=my]_&]:size-20" />
    <strong className="mt-4 whitespace-nowrap text-base font-bold leading-[22px] [[data-company-entry=my]_&]:text-lg [[data-company-entry=my]_&]:leading-[25px]">{title}</strong>
    <span className="mt-2 whitespace-pre-line text-sm font-medium leading-5 text-grayscale-600 [[data-company-entry=my]_&]:text-base [[data-company-entry=my]_&]:leading-[22px]">{description}</span>
  </>;
  const { highlighted, onChoose, ...events } = method ?? {};
  const color = !method
    ? "bg-grayscale-50 text-[#343a40] transition-colors hover:bg-[#343a40] hover:text-white [[data-company-entry=my]_[data-company-start]_&]:hover:bg-grayscale-50 [[data-company-entry=my]_[data-company-start]_&]:hover:text-[#343a40]"
    : highlighted ? "bg-[#343a40] text-white" : "bg-grayscale-50 text-[#343a40]";
  const className = `group flex h-[234px] flex-col items-center rounded-3xl px-4 py-6 text-center focus-visible:ring-2 focus-visible:ring-primary-400 [[data-company-entry=my]_&]:h-[273px] [[data-company-entry=my]_&]:py-8 ${color}`;
  if (onChoose) return <button type="button" className={className} {...events} onClick={onChoose}>{content}</button>;
  return <Link data-company-choice className={className} {...events} href={href} onClick={event => {
    if (href === "/bids" && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) showOnboardingWelcome();
  }}>{content}</Link>;
}

export function CompanyRegistrationMethods({ preview }: {
  readonly preview?: { signup: boolean; selected: number; onChoose: (index: number) => void };
}) {
  const params = useSearchParams();
  const signup = preview?.signup ?? (params.get("entry") !== "my");
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const selected = hovered ?? focused ?? preview?.selected;
  // 가입 시안은 선택한 카드에 따라 두 설명의 조사와 문장부호가 바뀐다.
  const documentSelected = signup && selected === 0;
  const methods = [
    {
      path: "document",
      title: "사업자등록증명서로 등록하기",
      iconSrc: "/icon/figma/documents.png",
      description: documentSelected ? "사업자등록증명을 확인하고\n인증 회사로 등록해요!" : "사업자등록증명서를 확인하고\n인증 회사로 등록해요.",
    },
    {
      path: "business-number",
      title: "사업자등록번호로 조회하기",
      iconSrc: "/icon/figma/company-number.png",
      description: `${signup && selected === 1 ? "회사정보" : "회사 정보"}를 먼저 확인한 뒤,\n미인증 회사로 등록해요${documentSelected ? "!" : "."}`,
    },
  ];

  return <div data-registration-methods data-company-entry={preview && (signup ? "signup" : "my")} className={`grid grid-cols-2 ${signup ? "gap-[10px]" : "gap-4"}`}>
    {methods.map(({ path, title, iconSrc, description }, index) => (
      <CompanyOptionCard
        key={path}
        href={`/auth/company/register/${path}`}
        title={title}
        iconSrc={iconSrc}
        recommended={path === "document"}
        description={description}
        method={{
          highlighted: selected === index,
          onMouseEnter: () => setHovered(index),
          onMouseLeave: () => setHovered(null),
          onFocus: () => { setHovered(null); setFocused(index); },
          onBlur: () => setFocused(null),
          onChoose: preview ? () => preview.onChoose(index) : undefined,
        }}
      />
    ))}
  </div>;
}
