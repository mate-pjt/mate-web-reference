import type { Metadata } from "next";

import { GoogleAuthPanel } from "@/features/auth/google-auth-panel";
import { sanitizeLocalNextPath } from "@/lib/auth-redirect";
import { noIndexRobots } from "@/lib/metadata";

type AuthPageProps = {
  readonly searchParams?: Promise<{
    readonly next?: string | string[];
    readonly returnTo?: string | string[];
    readonly error?: string | string[];
  }>;
};

export const metadata: Metadata = {
  title: "로그인 및 회원가입",
  description: "Google 또는 네이버 계정으로 Mate를 시작합니다.",
  robots: noIndexRobots,
};

function first(value?: string | string[]): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AuthPage({ searchParams }: AuthPageProps) {
  const params = searchParams ? await searchParams : {};
  const returnTo = sanitizeLocalNextPath(first(params.returnTo) ?? first(params.next));

  return (
    <GoogleAuthPanel errorCode={first(params.error)} returnTo={returnTo} />
  );
}
