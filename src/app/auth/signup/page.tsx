import type { Metadata } from "next";

import { SocialSignupClient } from "@/features/auth/social-signup-client";
import { readOAuthFlowId, sanitizeLocalNextPath } from "@/lib/auth-redirect";
import { noIndexRobots } from "@/lib/metadata";

type SocialSignupPageProps = {
  readonly searchParams?: Promise<{
    readonly returnTo?: string | string[];
    readonly flowId?: string | string[];
    readonly error?: string | string[];
  }>;
};

export const metadata: Metadata = {
  title: "Google 회원가입",
  robots: noIndexRobots,
};

function first(value?: string | string[]): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function SocialSignupPage({ searchParams }: SocialSignupPageProps) {
  const params = searchParams ? await searchParams : {};
  const flowId = readOAuthFlowId(params.flowId);

  return (
    <SocialSignupClient
      key={flowId ?? "invalid-flow"}
      flowId={flowId}
      errorCode={first(params.error)}
      returnTo={sanitizeLocalNextPath(first(params.returnTo))}
    />
  );
}
