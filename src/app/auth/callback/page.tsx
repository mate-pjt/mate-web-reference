import type { Metadata } from "next";

import { readSocialAuthProvider } from "@/data/auth/client";
import { OAuthCallbackClient } from "@/features/auth/oauth-callback-client";
import { readOAuthFlowId, sanitizeLocalNextPath } from "@/lib/auth-redirect";
import { noIndexRobots } from "@/lib/metadata";

type OAuthCallbackPageProps = {
  readonly searchParams?: Promise<{
    readonly returnTo?: string | string[];
    readonly flowId?: string | string[];
    readonly error?: string | string[];
    readonly provider?: string | string[];
  }>;
};

export const metadata: Metadata = {
  title: "소셜 로그인 확인",
  robots: noIndexRobots,
};

function first(value?: string | string[]): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function OAuthCallbackPage({ searchParams }: OAuthCallbackPageProps) {
  const params = searchParams ? await searchParams : {};
  const flowId = readOAuthFlowId(params.flowId);

  return (
    <OAuthCallbackClient
      key={flowId ?? "invalid-flow"}
      flowId={flowId}
      errorCode={first(params.error)}
      provider={readSocialAuthProvider(first(params.provider))}
      returnTo={sanitizeLocalNextPath(first(params.returnTo))}
    />
  );
}
