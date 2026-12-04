"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useRouter } from "@/lib/fixture-aware-router";

import { ButtonLink } from "@/components/ui/button";
import {
  COMPANY_DOCUMENT_RECOVERY_PATH,
  guardCompanyOnboardingRouteEntry,
} from "@/data/company-onboarding/pending-document-route-guard";
import { COMPANY_DOCUMENT_BROWSER_STATE_CHANGED_EVENT } from "@/data/company-onboarding/document-session";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

type GuardState = "CHECKING" | "ALLOW" | "REDIRECTING";
type ScopedGuardState = { readonly scope: string; readonly state: GuardState };

/** pending 문서 POST가 있으면 children(API flow)을 mount하기 전에 복구 route로 돌려보낸다. */
export function PendingDocumentRouteGuard({ children }: { readonly children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { authentication, status } = useAuthSession();
  const scope = status === "authenticated" && authentication
    ? `account:${authentication.account.id}:${pathname}`
    : `${status}:${pathname}`;
  const [checked, setChecked] = useState<ScopedGuardState | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (!active) return;
      if (status === "loading") {
        setChecked({ scope, state: "CHECKING" });
        return;
      }
      if (status !== "authenticated" || !authentication) {
        setChecked({ scope, state: "ALLOW" });
        return;
      }
      guardCompanyOnboardingRouteEntry({
        accountId: authentication.account.id,
        storage: window.sessionStorage,
        targetPath: pathname.replace(/^\/preview\/live(?=\/|$)/, "") || "/",
        onAllow: () => setChecked({ scope, state: "ALLOW" }),
        onRedirect: (path) => {
          setChecked({ scope, state: "REDIRECTING" });
          router.replace(path);
        },
      });
    };
    queueMicrotask(refresh);
    window.addEventListener(COMPANY_DOCUMENT_BROWSER_STATE_CHANGED_EVENT, refresh);
    return () => {
      active = false;
      window.removeEventListener(COMPANY_DOCUMENT_BROWSER_STATE_CHANGED_EVENT, refresh);
    };
  }, [authentication, pathname, router, scope, status]);

  const guardState = checked?.scope === scope ? checked.state : "CHECKING";

  if (guardState === "ALLOW") return children;
  return (
    <div className="rounded-xl bg-grayscale-50 px-6 py-10 text-center">
      <span aria-hidden className="mx-auto mb-4 block size-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" />
      <p className="type-body-8 text-grayscale-600">
        진행 중인 사업자등록증명 요청을 먼저 확인할게요.
      </p>
      {guardState === "REDIRECTING" ? (
        <ButtonLink className="mt-5" href={COMPANY_DOCUMENT_RECOVERY_PATH} size="lg">
          문서 요청 확인
        </ButtonLink>
      ) : null}
    </div>
  );
}
