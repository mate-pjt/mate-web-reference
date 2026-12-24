"use client";
import { usePathname } from "next/navigation";
import Link from "@/components/ui/fixture-link";
import { isLiveFixturePath } from "@/data/reference-preview/live-transport";

/**
 * 서비스 이용약관과 개인정보처리방침 화면으로 가는 링크 두 개다. 처리방침은 다른 링크보다 눈에 띄게 굵게 한다.
 * 미리보기 화면은 실제 서버를 읽는 약관 화면으로 나가지 않도록 `exampleHref`로 가고, 그 주소가 없으면 링크를 두지 않는다.
 */
export function LegalLinks({ preview = false, exampleHref, privacyClassName }: {
  preview?: boolean;
  exampleHref?: string;
  privacyClassName: string;
}) {
  const example = isLiveFixturePath(usePathname()) || preview;
  if (example && !exampleHref) return null;
  return <>
    <Link href={example ? exampleHref! : "/legal/terms"}>서비스 이용약관</Link>
    <span>·</span>
    <Link href={example ? exampleHref! : "/legal/privacy"} className={example ? undefined : `font-bold ${privacyClassName}`}>개인정보처리방침</Link>
  </>;
}
