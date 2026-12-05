"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { decideWebAppVersionNotice, getWebAppVersion, type WebAppVersionNotice } from "@/data/app-version/client";

/**
 * 앱을 처음 열 때 GET /api/v1/app-versions/web을 한 번 읽어 이 빌드 버전(NEXT_PUBLIC_APP_VERSION)과 비교한다.
 * - 최소 지원 버전보다 낮으면 화면 전체를 막고 새로고침만 할 수 있게 한다.
 * - 최신 버전보다만 낮으면 닫을 수 있는 안내 띠를 보여 준다.
 * - 같거나 높거나, 값이 없거나, 조회에 실패하면 아무것도 보여 주지 않는다.
 * - 미리보기(/preview, /preview/**)는 실제 서버와 분리된 화면이므로 조회도 안내도 하지 않는다.
 */
export function AppVersionNotice({ appVersion = process.env.NEXT_PUBLIC_APP_VERSION }: { appVersion?: string }) {
  const [notice, setNotice] = useState<WebAppVersionNotice>("none");
  const [dismissed, setDismissed] = useState(false);
  const pathname = usePathname() ?? "";
  const preview = pathname === "/preview" || pathname.startsWith("/preview/");
  const refreshButton = useRef<HTMLButtonElement>(null);
  const blocked = notice === "blocked" && !preview;

  useEffect(() => {
    if (!appVersion || preview) return;
    let active = true;
    getWebAppVersion()
      .then(server => { if (active) setNotice(decideWebAppVersionNotice(appVersion, server)); })
      // 버전 확인에 실패해도 서비스 이용은 막지 않는다.
      .catch(() => undefined);
    return () => { active = false; };
  }, [appVersion, preview]);

  // 화면을 막는 동안 배경 스크롤을 잠그고 초점을 새로고침 버튼으로 옮긴다.
  useEffect(() => {
    if (!blocked) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    refreshButton.current?.focus();
    return () => { document.body.style.overflow = overflow; };
  }, [blocked]);

  if (preview) return null;

  if (blocked) {
    return <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-5">
      {/* 누를 수 있는 것은 새로고침 버튼 하나뿐이라 Tab 이동을 그 버튼에 가둔다. */}
      <div role="alertdialog" aria-modal="true" aria-labelledby="app-version-blocked-title" className="w-full max-w-[420px] rounded-3xl bg-white px-6 pb-6 pt-10 text-center" onKeyDown={event => { if (event.key === "Tab") { event.preventDefault(); refreshButton.current?.focus(); } }}>
        <h2 id="app-version-blocked-title" className="text-xl font-bold leading-7 text-grayscale-900">업데이트가 필요해요</h2>
        <p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">지금 쓰는 버전(v{appVersion})은 더 이상 지원하지 않아요.<br />새로고침해서 최신 버전으로 이용해 주세요.</p>
        <button ref={refreshButton} type="button" onClick={() => window.location.reload()} className="mt-[30px] h-16 w-full rounded-2xl bg-primary-500 text-lg font-bold leading-[25px] text-white">새로고침</button>
      </div>
    </div>;
  }

  if (notice === "update-available" && !dismissed) {
    return <div role="status" className="flex items-center justify-center gap-3 bg-primary-100 px-5 py-3 text-sm font-medium text-primary-700">
      <span>새 버전이 있어요. 새로고침하면 최신 버전으로 이용할 수 있어요.</span>
      <button type="button" onClick={() => window.location.reload()} className="font-bold underline">새로고침</button>
      <button type="button" aria-label="새 버전 안내 닫기" onClick={() => setDismissed(true)} className="px-1 text-base leading-none">×</button>
    </div>;
  }

  return null;
}
