"use client";

import Link from "@/components/ui/fixture-link";
import Image from "@/components/ui/figma-image";
import { CloseIcon } from "@/components/icons";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { getCompanyBasicProfile } from "@/data/company-profile/client";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { useNotificationRealtime } from "@/features/notifications/notification-realtime-provider";
import { ButtonLink } from "./ui/button";
import { PreviewNotificationBell } from "./alarms/preview-notification-bell";
import { frameIdFromPath, notificationPopoverFrames, findFigmaFrame } from "@/data/reference-preview/figma-coverage";
import { detailFrameState } from "@/data/reference-preview/figma-bid-detail";
import { bidFrameState } from "@/data/reference-preview/figma-bids";
import { NotificationBell } from "./alarms/notification-bell";
import { isLiveFixturePath } from "@/data/reference-preview/live-transport";

const navigationItems = [
  { href: "/", label: "홈" },
  { href: "/bids", label: "입찰공고" },
  { href: "/qna", label: "자주  묻는  질문" },
  { href: "/news", label: "메이트 소식" },
] as const;

export function SiteHeader({ fixture = false }: { fixture?: boolean } = {}) {
  return <Suspense><SiteHeaderContent fixture={fixture} /></Suspense>;
}

function SiteHeaderContent({ fixture }: { fixture: boolean }) {
  const actualPathname = usePathname();
  const searchParams = useSearchParams();
  const fixturePathname = actualPathname.replace(/^\/preview\/live/, "") || "/";
  const pathname = fixture ? fixturePathname === "/home" ? "/" : fixturePathname : actualPathname;
  const { status } = useAuthSession();
  const { unreadCount } = useNotificationRealtime();
  const preview = pathname.startsWith("/preview");
  if (isLiveFixturePath(actualPathname) && !fixture) return null;

  const frameId = frameIdFromPath(pathname);
  const signedOut = (!!frameId && findFigmaFrame(frameId)?.category === "02" && detailFrameState(frameId).signedOut) || ["2855:113653", "2016:57355", "2045:59107"].includes(frameId ?? "") || pathname.startsWith("/preview/auth") || (!!frameId && findFigmaFrame(frameId)?.category === "01" && bidFrameState(frameId).signedOut);
  const category = frameId ? findFigmaFrame(frameId)?.category : undefined;
  const bidListPage = category === "01" || frameId === "3140:121033" || pathname === "/bids" || pathname === "/preview/bids";
  const bidDetailPage = category === "02" || pathname.startsWith("/bids/") || pathname.startsWith("/preview/bids/");
  const qnaPage = category === "11" || pathname === "/qna" || pathname === "/preview/qna";
  const newsListPage = category === "12" || pathname === "/news" || pathname === "/preview/news";
  const newsArticlePage = pathname.startsWith("/news/") || pathname.startsWith("/preview/news/");
  const companyGreeting = pathname.startsWith("/preview/bids") || category === "01" || (category === "02" && !detailFrameState(frameId ?? "").unverified) || pathname.startsWith("/preview/my") || !!category && Number(category) >= 4 && Number(category) <= 9;
  const homeFrame = !!frameId && (notificationPopoverFrames.includes(frameId) || category === "00");
  const homePage = homeFrame || pathname === "/" || pathname === "/preview/home";

  const companyFromMy = pathname.startsWith("/auth/company") && searchParams.get("entry") === "my";
  if (!companyFromMy && (pathname === "/auth" || pathname.startsWith("/auth/"))) return null;

  const loginPreview = pathname === "/preview/auth/signup" || frameId === "2306:88681";
  const authPreview = loginPreview || (category === "13" && frameId !== "3140:121033");
  if (authPreview) return (
    <header className={`figma-auth-background flex h-14 items-center justify-between pl-[68px] ${loginPreview ? "pr-[67px]" : "pr-[60px]"}`}>
      <Link className="flex items-center gap-[10px]" href="/preview/home">
        <Image src="/icon/mate-brand.svg" width={31.38} height={24} alt="" />
        <span className={`text-[18.46px] font-bold leading-[22px] ${loginPreview ? "text-primary-400" : ""}`}>메이트</span>
      </Link>
      <Link aria-label="가입 닫기" href="/preview/home" className={`grid place-items-center ${loginPreview ? "size-6 text-grayscale-700" : "size-8"}`}>
        <CloseIcon className={loginPreview ? "size-6" : "size-8"} />
      </Link>
    </header>
  );

  return (
    <header className="bg-basic-white">
      <div className="mx-auto flex min-h-14 w-full flex-wrap items-center justify-between gap-4 px-4 py-2 sm:px-8 xl:h-14 xl:flex-nowrap xl:px-[60px] xl:py-0">
        <div className="flex min-w-0 flex-wrap items-center gap-x-[38.77px] gap-y-2">
          <Link className="flex items-center gap-[10px] px-2 py-[7px]" href={preview ? "/preview/home" : "/"}>
            <Image className="h-6 w-[31.38px]" src="/icon/mate-brand.svg" alt="Mate" width={32} height={24} />
            <span className="text-[18.46px] font-bold leading-[22.03px] text-[#222529]">메이트</span>
          </Link>
          <nav aria-label="주요 메뉴" className="flex flex-wrap items-center">
            {navigationItems.map((item) => {
              const label = item.href === "/qna" ? homePage ? "자주  묻는 질문" : !bidListPage && !qnaPage ? "자주 묻는 질문" : item.label : item.label;
              const textWidth = item.href === "/" ? 16 : item.href === "/bids" ? 63 : item.href === "/qna" ? label === "자주  묻는  질문" ? 110 : label === "자주  묻는 질문" ? 106 : 102 : 82;
              const isCurrent =
                item.href === "/"
                  ? (pathname === "/" || pathname === "/preview/home" || homeFrame)
                  : ((category === "01" || frameId === "3140:121033") && item.href === "/bids") || (category === "11" && item.href === "/qna") || (category === "12" && frameId !== "3111:132163" && item.href === "/news") || pathname === item.href || pathname.startsWith(`${item.href}/`) || pathname === `/preview${item.href}`;

              return (
                <Link
                  aria-current={isCurrent ? "page" : undefined}
                  className={`whitespace-pre px-3.5 py-1 type-heading-9 transition-colors hover:text-grayscale-800 ${
                    isCurrent && !(item.href === "/news" && newsArticlePage) && !(item.href === "/bids" && bidDetailPage) ? item.href === "/" || qnaPage || newsListPage ? "text-grayscale-800" : "text-grayscale-900" : "text-grayscale-500"
                  }`}
                  href={preview && item.href === "/" ? "/preview/home" : preview ? `/preview${item.href}` : item.href}
                  key={item.href}
                >
                  <span className="block" style={{ minWidth: textWidth }}>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <>{preview ? <PreviewNotificationBell key={frameId ?? pathname} frameId={frameId} /> : <NotificationBell unreadCount={unreadCount} />}</>
          <div className="w-[1px] h-[12px] bg-border" />
          {!signedOut && (preview || status === "authenticated") ? <Link href={preview ? "/preview/my" : "/my"} className="flex h-9 w-[183px] items-center gap-2 text-lg font-bold leading-[1.4] text-grayscale-800"><span className="grid size-9 place-items-center rounded-full bg-grayscale-50"><Image src="/icon/24dp/ceo.svg" alt="" width={30} height={30} /></span><span className="w-[139px] whitespace-nowrap">{!preview ? <LiveCompanyGreeting /> : homeFrame || (companyGreeting && category !== "07" && frameId !== "2293:85613" && !(category === "06" && frameId && !["3137:52278", "3137:52419", "3137:52561", "3137:52702"].includes(frameId))) ? "(주)파인엠이에스님" : "반가운 사장님"}</span></Link> : <ButtonLink className="h-[38px] w-[143px]" href={preview ? "/preview/auth/signup" : "/auth"} variant="primary" size="sm">로그인 / 회원가입</ButtonLink>}
        </div>
      </div>
    </header>
  );
}

function LiveCompanyGreeting() {
  const { authentication } = useAuthSession();
  const companyId = authentication?.companyContext?.companyId;
  const token = authentication?.accessToken;
  const [profile, setProfile] = useState<{ companyId: number; accountId: number; name: string } | null>(null);
  const accountId = authentication?.account.id;
  useEffect(() => {
    if (!token || !companyId || !accountId) return;
    let active = true;
    void getCompanyBasicProfile(token, companyId).then(result => {
      if (active) setProfile({ companyId, accountId, name: result.companyName });
    }).catch(() => {});
    return () => { active = false; };
  }, [token, companyId, accountId]);
  return <>{profile && profile.companyId === companyId && profile.accountId === accountId ? `${profile.name}님` : "반가운 사장님"}</>;
}
