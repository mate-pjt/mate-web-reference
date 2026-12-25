"use client";

import { useState } from "react";
import { ActionButton } from "@/components/ui/reference-controls";

const COPIED_MILLISECONDS = 1_500;

/** 투찰금액을 숫자만 복사한다. 나라장터 투찰서의 금액 칸은 쉼표를 받지 않는다. */
export function CopyAmountButton({ amount }: { readonly amount: number }) {
  const [label, setLabel] = useState("금액 복사");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(amount));
      setLabel("복사했어요");
    } catch {
      setLabel("복사하지 못했어요");
    }
    window.setTimeout(() => setLabel("금액 복사"), COPIED_MILLISECONDS);
  };
  return <ActionButton aria-live="polite" onClick={() => void copy()} tone="secondary">{label}</ActionButton>;
}
