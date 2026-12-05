"use client";
import { useRouter } from "next/navigation";
import Link from "@/components/ui/fixture-link";
import { ActionButton } from "@/components/ui/reference-controls";

export function NewsArticleLoadFailure() {
  const router = useRouter();
  return <section role="alert" className="mx-auto w-[calc(100%-40px)] max-w-[680px] py-20 text-center text-base font-medium leading-[22px] text-grayscale-600">
    <p>소식을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
    <div className="mt-6 flex justify-center gap-3"><Link href="/news" className="flex min-h-10 items-center rounded-lg px-5 text-sm text-grayscale-700">목록으로</Link><ActionButton tone="secondary" onClick={() => router.refresh()}>다시 시도</ActionButton></div>
  </section>;
}
