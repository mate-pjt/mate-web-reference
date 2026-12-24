"use client";

import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { CompanyIcon, PersonIcon, SettingIcon, OutIcon } from "@/components/icons";
import type { ReactNode } from "react";

export type MySection = "company" | "documents" | "team" | "merge" | "alerts" | "settings";
/** 소속 회사가 없을 때 보이는 메뉴. 팀원과 회사 통합은 회사가 있어야 쓸 수 있어 뺀다. */
export const MENU_WITHOUT_COMPANY: readonly MySection[] = ["company", "alerts", "settings"];
const navigation: { section: MySection; href: string; label: string; icon: string }[] = [
  { section: "company", href: "/my", label: "나의 회사 정보", icon: "company" },
  { section: "team", href: "/my/team", label: "함께하는 팀원", icon: "ceo" },
  { section: "merge", href: "/my/company-merge", label: "나의 회사 통합", icon: "company" },
  { section: "alerts", href: "/my/alerts", label: "알림 설정 공고", icon: "alarm" },
  { section: "settings", href: "/my/settings", label: "설정 및 관리", icon: "setting" },
];

export function MyPageShell({ children, current, visible, preview = false, onLogout }: {
  children: ReactNode; current: MySection; visible?: readonly MySection[]; preview?: boolean; onLogout?: () => void;
}) {
  return <div className="mx-auto grid w-full max-w-[1668px] gap-6 px-5 py-[30px] md:grid-cols-[220px_minmax(0,1fr)] md:gap-6 md:px-8 md:py-[30px] xl:px-0">
    <aside className="min-w-0 md:pt-0">
      <nav aria-label="마이페이지 메뉴" className="flex gap-1 overflow-x-auto md:block">
        {navigation.filter(item => !visible || visible.includes(item.section)).map(item => <Link key={item.section} href={preview ? `/preview${item.href}` : item.href} aria-current={current === item.section || current === "documents" && item.section === "company" ? "page" : undefined} className={`flex shrink-0 items-center gap-2 h-[46px] rounded-lg px-3 py-3 text-base font-semibold leading-[22px] transition-colors ${current === item.section || current === "documents" && item.section === "company" ? "bg-grayscale-50 font-semibold text-grayscale-700" : "text-grayscale-500 hover:bg-grayscale-50 hover:text-grayscale-700"}`}>
          {item.section === "company" ? <CompanyIcon className="size-5 shrink-0" /> : item.section === "team" ? <PersonIcon className="size-5 shrink-0" /> : item.section === "merge" ? <Image unoptimized src={`/icon/figma/person-add${current === "merge" ? "-active" : ""}.png`} width={20} height={20} alt="" /> : item.section === "settings" ? <SettingIcon className="size-5 shrink-0" /> : <Image unoptimized src={item.section === "alerts" && current === "alerts" ? "/icon/figma/alarm-active.png" : `/icon/24dp/${item.icon}.svg`} width={20} height={20} alt="" />}{item.label}
        </Link>)}
        {onLogout ? <button className="flex h-[46px] w-full items-center gap-2 rounded-lg px-3 py-3 text-base font-semibold text-grayscale-400 hover:bg-grayscale-50" onClick={onLogout}><OutIcon className="size-5" />로그아웃</button> : preview ? <Link href="/preview/frames/3139-52557" className="flex h-[46px] items-center gap-2 px-3 text-base font-semibold text-grayscale-400"><OutIcon className="size-5" />로그아웃</Link> : null}
      </nav>
    </aside>
    <div className="min-w-0 max-w-[1180px]">{children}</div>
  </div>;
}
