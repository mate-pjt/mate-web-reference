"use client";

import { createContext, useContext, useMemo, useReducer, useRef, type ReactNode } from "react";

type Scope = { accountId: number; companyId: number };
const PhotoNotice = createContext<{
  revision: number;
  confirm: (scope: Scope) => void;
  consume: (scope: Scope) => boolean;
} | null>(null);

/** 편집과 상세가 함께 쓰는 동안만 확정된 사진 변경을 기억한다. */
export function CompanyPhotoNoticeProvider({ children }: { children: ReactNode }) {
  const pending = useRef<Scope | null>(null);
  const [revision, notify] = useReducer((value: number) => value + 1, 0);
  const notice = useMemo(() => ({
    revision,
    confirm(scope: Scope) { pending.current = scope; notify(); },
    consume({ accountId, companyId }: Scope) {
      const change = pending.current;
      pending.current = null;
      return change?.accountId === accountId && change.companyId === companyId;
    },
  }), [revision]);
  return <PhotoNotice.Provider value={notice}>{children}</PhotoNotice.Provider>;
}

export function useCompanyPhotoNotice() {
  return useContext(PhotoNotice);
}
