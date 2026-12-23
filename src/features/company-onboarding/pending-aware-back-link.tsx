"use client";

import { useEffect, useState } from "react";
import Link from "@/components/ui/fixture-link";
import { CloseIcon, StrokeLeftArrowIcon } from "@/components/icons";

import { hasAccountOwnedPendingCompanyDocument } from "@/data/company-onboarding/pending-document-route-guard";
import { COMPANY_DOCUMENT_BROWSER_STATE_CHANGED_EVENT } from "@/data/company-onboarding/document-session";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

export function PendingAwareBackLink({
  hiddenWhenDocumentPending,
  asClose = false,
  href,
  onBack,
}: {
  readonly hiddenWhenDocumentPending: boolean;
  readonly asClose?: boolean;
  readonly href: string;
  readonly onBack?: () => void;
}) {
  const { authentication, status } = useAuthSession();
  const [checked, setChecked] = useState<{
    readonly accountId: number;
    readonly hidden: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (!active) return;
      if (!hiddenWhenDocumentPending || status !== "authenticated" || !authentication) {
        setChecked(null);
        return;
      }
      setChecked({
        accountId: authentication.account.id,
        hidden: hasAccountOwnedPendingCompanyDocument(
          window.sessionStorage,
          authentication.account.id,
        ),
      });
    };
    queueMicrotask(refresh);
    window.addEventListener(COMPANY_DOCUMENT_BROWSER_STATE_CHANGED_EVENT, refresh);
    return () => {
      active = false;
      window.removeEventListener(COMPANY_DOCUMENT_BROWSER_STATE_CHANGED_EVENT, refresh);
    };
  }, [authentication, hiddenWhenDocumentPending, status]);

  const hidden = hiddenWhenDocumentPending && (
    status === "loading" ||
    (status === "authenticated" && authentication && (
      checked?.accountId !== authentication.account.id || checked.hidden
    ))
  );
  if (hidden) return null;
  if (asClose) {
    if (onBack) return <button type="button" aria-label="서류 첨부 닫기" className="size-6 text-grayscale-700" onClick={onBack}><CloseIcon className="size-6" /></button>;
    return <Link href={href} aria-label="서류 첨부 닫기" className="size-6 text-grayscale-700"><CloseIcon className="size-6" /></Link>;
  }
  const className = "flex h-[22px] items-center gap-2 text-base font-medium leading-[22px] text-grayscale-600 hover:text-grayscale-700";
  const label = <><StrokeLeftArrowIcon aria-hidden className="size-4" />뒤로가기</>;
  return onBack
    ? <button type="button" className={className} onClick={onBack}>{label}</button>
    : <Link className={className} href={href}>{label}</Link>;
}
