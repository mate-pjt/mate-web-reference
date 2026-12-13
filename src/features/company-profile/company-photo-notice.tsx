"use client";

import { createContext, useContext, useMemo, useRef, type ReactNode } from "react";

type Scope = { accountId: number; companyId: number };
const PhotoNotice = createContext<{
  confirm: (scope: Scope) => void;
  consume: (scope: Scope) => boolean;
} | null>(null);

/** 편집과 상세가 함께 쓰는 동안만 확정된 사진 변경을 기억한다. */
export function CompanyPhotoNoticeProvider({ children }: { children: ReactNode }) {
  const pending = useRef<Scope | null>(null);
  const notice = useMemo(() => ({
    confirm(scope: Scope) { pending.current = scope; },
    consume({ accountId, companyId }: Scope) {
      const change = pending.current;
      pending.current = null;
      return change?.accountId === accountId && change.companyId === companyId;
    },
  }), []);
  return <PhotoNotice.Provider value={notice}>{children}</PhotoNotice.Provider>;
}

export function useCompanyPhotoNotice() {
  return useContext(PhotoNotice);
}
