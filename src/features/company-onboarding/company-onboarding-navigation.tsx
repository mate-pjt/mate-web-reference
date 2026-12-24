"use client";

import { useState, type ReactNode } from "react";
import { MENU_WITHOUT_COMPANY, MyPageShell } from "@/components/my-page-shell";
import { ActionButton } from "@/components/ui/reference-controls";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { useRouter } from "@/lib/fixture-aware-router";

export function CompanyOnboardingNavigation({ children = <span /> }: { children?: ReactNode }) {
  const { logout } = useAuthSession();
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function signOut() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await logout();
      router.replace("/");
    } catch {
      setError("로그아웃하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }
  return <>
    <MyPageShell current="company" visible={MENU_WITHOUT_COMPANY} onLogout={() => setConfirm(true)}>{children}</MyPageShell>
    {confirm && <ReferenceDialog title="로그아웃 할까요?" onClose={() => { if (!busy) setConfirm(false); }} footer={<><ActionButton tone="secondary" disabled={busy} onClick={() => setConfirm(false)}>취소</ActionButton><ActionButton disabled={busy} onClick={() => void signOut()}>{busy ? "로그아웃 중..." : "로그아웃"}</ActionButton></>}>로그아웃 후에도 언제든 다시 돌아올 수 있어요.{error && <p role="alert">{error}</p>}</ReferenceDialog>}
  </>;
}
