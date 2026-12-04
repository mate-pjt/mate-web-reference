"use client";

import { useRouter } from "@/lib/fixture-aware-router";
import { Button } from "@/components/ui/button";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

const RECOMMENDED_BIDS_PATH = "/bids?matched=1";

export function HomeAuthCta({ preview = false }: { preview?: boolean }) {
  const router = useRouter();
  const { status } = useAuthSession();

  function handleClick(): void {
    const destination = preview ? "/preview/bids" : status === "authenticated"
      ? RECOMMENDED_BIDS_PATH
      : `/auth?next=${encodeURIComponent(RECOMMENDED_BIDS_PATH)}`;

    router.push(destination);
  }

  return (
    <Button
      className="h-12 min-w-[151px] !rounded-xl"
      disabled={!preview && status === "loading"}
      onClick={handleClick}
      size="sm"
    >
      맞춤공고 확인하기
    </Button>
  );
}
