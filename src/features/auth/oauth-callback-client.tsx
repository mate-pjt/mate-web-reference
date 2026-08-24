"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { AuthApiError, completeGoogleOAuthSession } from "@/data/auth/client";
import { sanitizeLocalNextPath } from "@/lib/auth-redirect";
import { getAuthErrorMessage } from "./auth-error-message";
import { useAuthSession } from "./session/auth-session-provider";

type OAuthCallbackClientProps = {
  readonly returnTo: string;
  readonly errorCode?: string;
};

function postAuthPath(returnTo: string): string {
  const safePath = sanitizeLocalNextPath(returnTo);
  return safePath.startsWith("/auth") ? "/bids" : safePath;
}

let completionPromise: ReturnType<typeof completeGoogleOAuthSession> | null = null;

function completeOAuthSessionOnce() {
  completionPromise ??= completeGoogleOAuthSession();
  return completionPromise;
}

export function OAuthCallbackClient({
  returnTo,
  errorCode,
}: OAuthCallbackClientProps) {
  const router = useRouter();
  const { acceptAuthentication } = useAuthSession();
  const [completionError, setCompletionError] = useState<string | null>(null);

  useEffect(() => {
    if (errorCode) return;

    let active = true;
    void completeOAuthSessionOnce()
      .then((authentication) => {
        if (!active) return;
        acceptAuthentication(authentication);
        router.replace(postAuthPath(returnTo));
      })
      .catch((error: unknown) => {
        if (!active) return;
        setCompletionError(
          error instanceof AuthApiError
            ? getAuthErrorMessage(error.code)
            : "Mate 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.",
        );
      });

    return () => {
      active = false;
    };
  }, [acceptAuthentication, errorCode, returnTo, router]);

  if (errorCode) {
    return (
      <AuthCallbackMessage
        description={getAuthErrorMessage(errorCode)}
        title="Google 로그인을 완료하지 못했어요"
      />
    );
  }

  if (completionError) {
    return (
      <AuthCallbackMessage
        description={completionError}
        retryCurrentPage
        title="로그인 상태를 확인하지 못했어요"
      />
    );
  }

  return (
    <AuthCallbackMessage
      description="안전하게 로그인 세션을 완료하고 있어요."
      loading
      title="Google 로그인 확인 중"
    />
  );
}

function AuthCallbackMessage({
  title,
  description,
  loading = false,
  retryCurrentPage = false,
}: {
  readonly title: string;
  readonly description: string;
  readonly loading?: boolean;
  readonly retryCurrentPage?: boolean;
}) {
  return (
    <section className="w-full max-w-[440px] rounded-2xl border border-grayscale-100 bg-white p-8 text-center shadow-[var(--shadow-floating)]">
      {loading ? (
        <span
          aria-hidden
          className="mx-auto mb-5 block size-9 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400"
        />
      ) : null}
      <h1 className="type-heading-5 text-grayscale-900">{title}</h1>
      <p className="mt-3 type-body-8 text-grayscale-600">{description}</p>
      {!loading ? (
        <div className="mt-7">
          {retryCurrentPage ? (
            <Button onClick={() => window.location.reload()} size="lg">
              다시 확인하기
            </Button>
          ) : (
            <ButtonLink href="/auth" size="lg">
              Google 로그인 다시 시작
            </ButtonLink>
          )}
        </div>
      ) : null}
    </section>
  );
}
