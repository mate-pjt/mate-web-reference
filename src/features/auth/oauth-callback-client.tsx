"use client";

import { useRouter } from "@/lib/fixture-aware-router";
import { useEffect, useRef, useState } from "react";

import { ButtonLink } from "@/components/ui/button";
import { AuthApiError, completeSocialOAuthSession, type SocialAuthProvider } from "@/data/auth/client";
import { resolvePostAuthPath, sanitizeLocalNextPath } from "@/lib/auth-redirect";
import { getAuthErrorMessage, socialProviderLabel } from "./auth-error-message";
import { useAuthSession } from "./session/auth-session-provider";

type OAuthCallbackClientProps = {
  readonly returnTo: string;
  readonly flowId?: string;
  readonly errorCode?: string;
  /** 백엔드 콜백이 붙인 공급자. 로그인 완료 요청은 이 공급자의 경로로만 보낸다. */
  readonly provider?: SocialAuthProvider;
};

export function OAuthCallbackClient({
  flowId,
  returnTo,
  errorCode,
  provider = "google",
}: OAuthCallbackClientProps) {
  const label = socialProviderLabel(provider);
  const completion = useRef<{
    flowId: string;
    promise: ReturnType<typeof completeSocialOAuthSession>;
  } | null>(null);
  const router = useRouter();
  const { acceptAuthentication } = useAuthSession();
  const [completionError, setCompletionError] = useState<string | null>(null);

  useEffect(() => {
    if (errorCode || !flowId) return;

    let active = true;
    // React Strict Mode must reuse this attempt's one-use completion request.
    if (completion.current?.flowId !== flowId) {
      completion.current = { flowId, promise: completeSocialOAuthSession(flowId, provider) };
    }
    void completion.current.promise
      .then((authentication) => {
        if (!active) return;
        acceptAuthentication(authentication);
        router.replace(resolvePostAuthPath(returnTo));
      })
      .catch((error: unknown) => {
        if (!active) return;
        setCompletionError(
          error instanceof AuthApiError
            ? getAuthErrorMessage(error.code, provider)
            : "Mate 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.",
        );
      });

    return () => {
      active = false;
    };
  }, [acceptAuthentication, errorCode, flowId, provider, returnTo, router]);

  if (errorCode) {
    return (
      <AuthCallbackMessage
        label={label}
        // 공급자가 꺼진 서버면 다른 방법을 고르도록 로그인 선택 화면으로 돌려보낸다.
        actionLabel={errorCode === "OAUTH_PROVIDER_NOT_CONFIGURED" ? "로그인 화면으로 돌아가기" : undefined}
        returnTo={returnTo}
        description={getAuthErrorMessage(errorCode, provider)}
        title={`${label} 로그인을 완료하지 못했어요`}
      />
    );
  }

  if (!flowId) {
    return (
      <AuthCallbackMessage
        label={label}
        // 로그인 시도가 없으면 어느 방법이었는지 알 수 없어 특정 로그인 이름을 쓰지 않는다.
        actionLabel="로그인 다시 시작"
        returnTo={returnTo}
        description="로그인 시도를 확인할 수 없어요. 로그인을 다시 시작해 주세요."
        title="로그인을 다시 시작해 주세요"
      />
    );
  }

  if (completionError) {
    return (
      <AuthCallbackMessage
        label={label}
        returnTo={returnTo}
        description={completionError}
        title="로그인 상태를 확인하지 못했어요"
      />
    );
  }

  return (
    <AuthCallbackMessage
      label={label}
      returnTo={returnTo}
      description="안전하게 로그인 세션을 완료하고 있어요."
      loading
      title={`${label} 로그인 확인 중`}
    />
  );
}

function AuthCallbackMessage({
  title,
  description,
  label,
  actionLabel,
  loading = false,
  returnTo,
}: {
  readonly title: string;
  readonly label: string;
  readonly actionLabel?: string;
  readonly description: string;
  readonly loading?: boolean;
  readonly returnTo: string;
}) {
  return (
    <section className="w-full max-w-[440px] rounded-2xl border border-grayscale-100 bg-white p-8 text-center shadow-[var(--shadow-floating)]">
      {loading ? (
        <span
          aria-hidden
          className="mx-auto mb-5 block size-9 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400"
        />
      ) : null}
      <h1 className="type-heading-5 text-grayscale-800">{title}</h1>
      <p className="mt-3 type-body-8 text-grayscale-600">{description}</p>
      {!loading ? (
        <div className="mt-7">
          <ButtonLink href={`/auth?returnTo=${encodeURIComponent(sanitizeLocalNextPath(returnTo))}`} size="lg">
            {actionLabel ?? `${label} 로그인 다시 시작`}
          </ButtonLink>
        </div>
      ) : null}
    </section>
  );
}
