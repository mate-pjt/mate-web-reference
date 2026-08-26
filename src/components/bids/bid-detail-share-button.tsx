"use client";

import { useState } from "react";

import { ShareIcon } from "@/components/icons";

export function BidDetailShareButton({ title }: { readonly title: string }) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_500);
    } catch (error) {
      // 사용자가 공유 창을 닫는 것은 오류가 아니므로 화면 상태를 그대로 유지한다.
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  };

  return (
    <button
      aria-label="공고 공유하기"
      className="inline-flex size-8 items-center justify-center rounded-full text-grayscale-500 transition hover:bg-grayscale-100 hover:text-grayscale-800"
      onClick={() => void share()}
      title={copied ? "링크를 복사했어요" : "공고 공유하기"}
      type="button"
    >
      <ShareIcon aria-hidden className="size-5" />
    </button>
  );
}
