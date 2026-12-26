"use client";

import Link from "@/components/ui/fixture-link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlarmPageClient } from "@/components/alarms/alarm-page-client";
import { SiteHeader } from "@/components/site-header";
import { withdrawMyAccount } from "@/data/auth/client";
import type { AuthenticationResponse } from "@/data/auth/api-types";
import { installLiveFixtureTransport, readLiveFixtureRequests } from "@/data/reference-preview/live-transport";
import { AuthSessionOverrideProvider, type AuthSessionContextValue } from "@/features/auth/session/auth-session-provider";
import { NotificationRealtimeOverrideProvider } from "@/features/notifications/notification-realtime-provider";
import { createBidsFixtureData } from "./live-fixtures/bids";
import { getLiveFixtureRuntime, resetLiveFixtureRuntime } from "./live-fixtures/runtime";
import { LiveCompanyFixtureView } from "./live-fixtures/company-view";
import { getMyNotificationUnreadCount } from "@/data/notifications/client";
import { HomeLanding } from "@/components/home/home-landing";
import { HomeBidCards } from "@/components/home/home-bid-cards";
import { QnaScreen } from "@/components/qna/qna-screen";
import { liveQnaItems } from "@/data/qna/live-reader";
import { NewsFeed } from "@/features/news/news-feed";
import { NewsArticleScreen } from "@/features/news/news-article";
import { readNews, readNewsArticle } from "@/data/news/reader";
import { NotificationEmailSettings } from "@/features/notification-settings/notification-email-settings";
import { SettingsScreen } from "@/features/settings/settings-screen";
import { GoogleAuthPanel } from "@/features/auth/google-auth-panel";
import { SocialSignupClient } from "@/features/auth/social-signup-client";
import AuthLayout from "@/app/auth/layout";
import { BidListClient } from "@/components/bids/bid-list-client";
import { BidDetailView } from "@/components/bids/bid-detail-view";
import { BidAlertBoard } from "@/features/bid-alerts/bid-alert-board";
import { AgencyListScreen } from "@/features/bid-analysis/agency-list-screen";
import { AgencyScreen } from "@/features/bid-analysis/agency-screen";
import { CompanyRankingScreen } from "@/features/bid-analysis/company-ranking-screen";
import { ForecastListScreen } from "@/features/bid-analysis/forecast-list-screen";
import { ForecastNoticeScreen } from "@/features/bid-analysis/forecast-notice-screen";
import { PerformanceScreen } from "@/features/bid-analysis/performance-screen";
import { ScorecardScreen } from "@/features/bid-analysis/scorecard-screen";

/** Runs the actual page/controller and API mapper against an isolated in-memory transport. */
export function LiveFixtureScreen({ screen, scenario, query = "" }: { screen: string; scenario: string; query?: string }) {
  const runtime = useMemo(() => getLiveFixtureRuntime(scenario, screen), [scenario, screen]);
  const [ready, setReady] = useState(false);
  const [authentication, setAuthentication] = useState<AuthenticationResponse | null>(() => runtime.readAuthentication());
  const [unreadCount, setUnreadCount] = useState(0);
  const [revision, setRevision] = useState(0);
  const [requests, setRequests] = useState<ReturnType<typeof readLiveFixtureRequests>>([]);
  const requestResync = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    const dispose = installLiveFixtureTransport(runtime.handler);
    let active = true;
    void Promise.resolve().then(() => { if (active) setReady(true); });
    return () => { active = false; dispose(); };
  }, [runtime]);
  useEffect(() => {
    if (!ready || !authentication) return;
    let active = true;
    void getMyNotificationUnreadCount(authentication.accessToken).then(result => {
      if (active) setUnreadCount(result.unreadCount);
    }).catch(() => {});
    return () => { active = false; };
  }, [ready, authentication, revision]);
  const session = useMemo<AuthSessionContextValue>(() => ({
    authentication,
    status: authentication ? "authenticated" : "unauthenticated",
    acceptAuthentication: value => setAuthentication(runtime.acceptAuthentication(value)),
    refreshAuthentication: async () => {
      const value = runtime.readAuthentication();
      if (!value) throw new Error("목 테스트 세션이 종료되었습니다.");
      setAuthentication(value);
      return value;
    },
    logout: async () => { runtime.logout(); setAuthentication(null); },
    withdrawAccount: async input => {
      if (!authentication) return false;
      await withdrawMyAccount(authentication.accessToken, input);
      if (runtime.readAuthentication() !== authentication) return false;
      runtime.logout();
      setAuthentication(null);
      return true;
    },
  }), [authentication, runtime]);
  const realtime = useMemo(() => ({ unreadCount: authentication ? unreadCount : 0, resyncRevision: revision, requestResync }), [requestResync, revision, unreadCount, authentication]);
  const bidData = useMemo(() => createBidsFixtureData(scenario, Number(screen.split("/")[1]) || undefined), [scenario, screen]);
  const companyContent = LiveCompanyFixtureView({ screen: `${screen}${query ? `?${query}` : ""}`, scenario });
  const authContent = screen === "auth" ? <GoogleAuthPanel returnTo="/bids" /> : screen === "auth/signup" ? <SocialSignupClient flowId="00000000-0000-4000-8000-000000000123" returnTo="/bids" /> : screen.startsWith("auth/company") ? companyContent : null;
  const article = screen.startsWith("news/") ? readNewsArticle(screen.slice(5)) : undefined;
  const content = screen === "alarms" ? <AlarmPageClient />
    : screen === "home" ? <HomeLanding bids={<HomeBidCards bids={bidData.homeBids} />} />
    : screen === "qna" ? <QnaScreen items={liveQnaItems} />
    : screen === "news" ? <NewsFeed articles={readNews()} />
    : article ? <NewsArticleScreen article={article} />
    : screen === "bids" ? <BidListClient {...bidData.listProps} />
    : /^bids\/\d+$/.test(screen) ? <BidDetailView {...bidData.detailProps} />
    : /^forecasts\/\d+$/.test(screen) ? <ForecastNoticeScreen detail={bidData.detailProps.detail} />
    : screen === "forecasts" ? <ForecastListScreen />
    : screen === "forecasts/scorecard" ? <ScorecardScreen />
    : screen.startsWith("analysis") ? <LiveAnalysisScreen keyword={new URLSearchParams(query).get("keyword") ?? ""} screen={screen} />
    : screen === "my/alerts" ? <BidAlertBoard />
    : screen === "my/settings/notifications" ? <NotificationEmailSettings />
    : screen === "my/settings" ? <SettingsScreen />
    : screen === "my/settings/account" ? <SettingsScreen page="account" />
    : screen === "my/settings/service" ? <SettingsScreen page="service" />
    : authContent ? <AuthLayout>{authContent}</AuthLayout>
    : companyContent;

  if (!ready) return <p role="status" className="p-8">목 데이터 테스트 화면을 준비하고 있어요.</p>;
  return <AuthSessionOverrideProvider value={session}><NotificationRealtimeOverrideProvider value={realtime}>
    <div data-live-fixture={screen || "index"} data-fixture-state={scenario} className="flex min-h-dvh w-full flex-col">
      <SiteHeader fixture />
      <div className="flex min-h-0 flex-1 flex-col">
        {content ?? <div className="mx-auto w-full max-w-[1180px] p-8">
          <h1 className="text-3xl font-bold">실제 화면 컴포넌트 · 목 API 검증</h1>
          <p className="mt-4 text-grayscale-600">실제 API는 호출하지 않습니다. 목록·읽음·오류·재시도는 실제 화면 코드와 API 클라이언트를 통해 메모리 데이터로 동작합니다.</p>
          <h2 className="mt-8 text-xl font-bold">데이터가 있는 상태로 확인하기</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">{[
            ["공고 목록 · Figma 원본 값", "bids?state=figma&bidTypes=CONSTRUCTION"],
            ["알림 4건 · Figma 원본 값", "alarms?state=alarms-default"],
            ["알림 40건 · 추가 조회 실패 후 재시도", "alarms?state=page-error"],
            ["공고 알림 · Figma 카드 6개와 선택·해제", "my/alerts?state=bid-alerts-default"],
            ["공고 알림 · 취소 공고 조회와 해제", "my/alerts?state=bid-alerts-cancelled"],
            ["공고 알림 · 개찰이 끝난 공고의 우리 회사와 AI 결과", "my/alerts?state=bid-alerts-analysis"],
            ["공고 상세 · AI 투찰가와 계산기", "bids/2?state=price"],
            ["공고 상세 · 개찰 분석", "bids/2?state=result-analysis"],
            ["투찰 분석 · 우리 회사 투찰 성적", "analysis?state=analysis"],
            ["투찰 분석 · 업체 랭킹과 업체 찾기", "analysis/companies?state=analysis"],
            ["투찰 분석 · 발주기관", "analysis/agencies?state=analysis"],
            ["AI 예측 · 공고마다 AI 투찰가", "forecasts?state=analysis"],
            ["AI 예측 · 공고 하나 자세히", "forecasts/20000?state=analysis"],
            ["AI 예측 · AI 성적표", "forecasts/scorecard?state=analysis"],
            ["회사 정보 · 변경 제안 있음", "my/company?state=company-updates"],
            ["팀원 · 초대와 합류 요청", "my/team/requests?state=team-mixed"],
            ["회사 통합 · 대표자와 팀원 검토", "my/company-merge/3?companyId=77&state=merge"],
            ["사업자번호 등록 · 직접 입력값 별도 저장", "auth/company/register/business-number?state=onboarding-number"],
            ["기등록 회사 소속 신청 · 305-81-78663", "auth/company/register/business-number?state=onboarding-number-verified"],
            ["폐업 안내와 번호 변경 · 305-81-78663", "auth/company/register/business-number?state=onboarding-number-closed"],
            ["서류함 · 로컬 PDF 미리보기", "my/documents?state=documents"],
            ["이메일 인증 · 테스트 인증번호 1234", "my/settings/notifications"],
          ].map(([label, path]) => <li key={path}><Link className="block rounded-xl border border-grayscale-200 p-4 text-primary-500" href={`/preview/live/${path}`}>{label}</Link></li>)}</ul>
          {screen ? <p role="status" className="mt-4">이 화면의 목 데이터 연결을 준비 중입니다: /{screen}</p> : null}
          <ul className="mt-6 space-y-3">{["alarms-default", "alarms-read", "alarms-read-all", "alarms-empty", "many", "load-error", "page-error", "read-error", "delete-error", "delete-refresh-error", "guest"].map(state => <li key={state}><Link className="text-primary-500 underline" href={`/preview/live/alarms?state=${state}`}>알림 · {state}</Link></li>)}</ul>
          <ul className="mt-6 space-y-3">{["popover-default", "popover-read", "popover-read-all", "popover-empty", "popover-guest", "popover-load-error", "popover-read-error"].map(state => <li key={state}><Link className="text-primary-500 underline" href={`/preview/live/home?state=${state}`}>알림 팝업 · {state}</Link></li>)}</ul>
          <ul className="mt-6 space-y-3">{["default", "unregistered", "updates", "previous-year", "empty", "load-error", "page-error", "release-error"].map(state => <li key={state}><Link className="text-primary-500 underline" href={`/preview/live/my/alerts?state=bid-alerts-${state}`}>공고 알림 · {state}</Link></li>)}</ul>
          <ul className="mt-6 space-y-3">{["home", "bids", "bids/2", "my", "my/company", "my/company/edit", "my/documents", "my/team", "my/team/requests", "my/team/positions", "my/company-merge", "my/alerts", "my/settings", "my/settings/account", "my/settings/service", "my/settings/notifications", "auth", "auth/signup", "auth/company", "auth/company/register", "auth/company/register/document", "auth/company/register/business-number", "auth/company/find", "qna", "news", "news/company-merge"].map(path => <li key={path}><Link className="text-primary-500 underline" href={`/preview/live/${path}`}>/{path}</Link></li>)}</ul>
        </div>}
      </div>
      <details className="fixed bottom-3 left-3 z-50 max-w-[90vw] rounded-xl border border-grayscale-200 bg-white/95 p-3 text-xs shadow-sm">
        <summary className="cursor-pointer">{scenario.startsWith("backend-e2e-") ? "실제 로컬 Backend · 격리 PostgreSQL · 합성 알림" : "실제 컴포넌트 · 목 API · 서버 저장 없음"}</summary>
        <div className="mt-2 flex gap-4"><Link className="text-primary-500" href="/preview/live">목 상태 목록</Link><button onClick={() => setRequests(readLiveFixtureRequests())}>요청 기록 확인</button><button onClick={requestResync}>실시간 갱신 재현</button><button onClick={() => { resetLiveFixtureRuntime(scenario); window.location.reload(); }}>목 상태 초기화</button></div>
        <ol className="mt-3 max-h-48 overflow-auto">{requests.map((request, index) => <li key={index}>{request.method} {request.path} → {request.status}</li>)}</ol>
      </details>
    </div>
  </NotificationRealtimeOverrideProvider></AuthSessionOverrideProvider>;
}

function LiveAnalysisScreen({ screen, keyword }: { readonly screen: string; readonly keyword: string }) {
  const [, section, id] = screen.split("/");
  if (section === "companies") return id ? <PerformanceScreen target={Number(id)} /> : <CompanyRankingScreen />;
  if (section === "agencies") return id ? <AgencyScreen agencyId={Number(id)} /> : <AgencyListScreen initialKeyword={keyword} key={keyword} />;
  return <PerformanceScreen target={null} />;
}
