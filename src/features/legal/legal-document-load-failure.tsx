"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ActionButton } from "@/components/ui/reference-controls";

/** 약관을 읽지 못했을 때의 안내다. 다시 시도하면 서버가 같은 문서를 다시 읽고, 읽는 동안 버튼을 막는다. */
export function LegalDocumentLoadFailure({ title }: { title: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <section role="alert" className="mx-auto w-[calc(100%-40px)] max-w-[680px] py-20 text-center text-base font-medium leading-[22px] text-grayscale-600">
    <h1 className="text-xl font-bold leading-7 text-grayscale-800">{title}</h1>
    <p className="mt-3">문서를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
    <ActionButton tone="secondary" className="mt-6" disabled={pending} onClick={() => startTransition(() => router.refresh())}>{pending ? "불러오는 중..." : "다시 시도"}</ActionButton>
  </section>;
}
