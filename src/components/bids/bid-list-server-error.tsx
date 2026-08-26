"use client";

import { useRouter } from "next/navigation";

export function BidListServerError() {
  const router = useRouter();
  return (
    <div className="flex min-h-[640px] flex-col items-center justify-center gap-4 bg-white text-center">
      <p className="text-grayscale-800 type-heading-7">공고 목록을 불러오지 못했어요</p>
      <p className="text-grayscale-500 type-body-5">잠시 후 다시 확인해 주세요.</p>
      <button
        className="rounded-[8px] bg-primary-400 px-5 py-2 text-white type-body-5"
        onClick={() => router.refresh()}
        type="button"
      >
        다시 시도
      </button>
    </div>
  );
}
