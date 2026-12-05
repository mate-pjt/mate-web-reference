"use client";

import { useState } from "react";

import { RightArrowIcon } from "@/components/icons";
import Image from "@/components/ui/figma-image";
import { ActionButton } from "@/components/ui/reference-controls";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import type { BidNoticeCorrectionRoundListApiResponse } from "@/data/bids/detail-api-types";
import { loadBidNoticeCorrectionRounds } from "@/data/bids/detail-reader";
import { useRouter } from "@/lib/fixture-aware-router";

import { BidDetailState } from "./bid-detail-layout";
import { formatDate } from "./bid-detail-presentation";
import { useBidSection } from "./bid-detail-sections";

type CorrectionRound = BidNoticeCorrectionRoundListApiResponse["items"][number];

const card = "rounded-[20px] bg-white p-6 shadow-[0_0_20px_rgba(0,0,0,0.02)]";

/**
 * 같은 원본 공고번호의 공개 차수가 둘 이상이면 정정 횟수 안내와 차수 선택 창을 보여 준다.
 * API: `GET /api/v1/bid-notices/{id}/correction-rounds` (최신 차수 먼저, 현재 차수 포함).
 * 차수가 하나뿐이거나 불러오는 중이면 아무것도 그리지 않고, 실패하면 다시 시도 안내를 보여 준다.
 */
export function BidDetailCorrectionRounds({ bidNoticeId, returnTo }: { readonly bidNoticeId: number; readonly returnTo: string }) {
  const rounds = useBidSection<BidNoticeCorrectionRoundListApiResponse>(
    `${bidNoticeId}:correction-rounds`,
    (signal) => loadBidNoticeCorrectionRounds(bidNoticeId, signal),
  );
  const [open, setOpen] = useState(false);

  if (rounds.error && !rounds.data) {
    return <section className={card}><BidDetailState label="정정 이력을 불러오지 못했어요." onRetry={rounds.retry} /></section>;
  }
  const items = rounds.data?.items ?? [];
  if (items.length < 2) return null;

  return (
    <section className={card} aria-label="정정 이력">
      <div className="flex h-8 items-center justify-between">
        <p className="text-lg font-bold leading-[25px] text-grayscale-900">
          이 입찰공고, <span className="text-primary-400">{items.length - 1}번</span>이나 바뀌었어요!
        </p>
        <button className="flex h-8 items-center gap-1 rounded-lg px-3 text-sm font-medium leading-5 text-grayscale-600 hover:bg-grayscale-50" onClick={() => setOpen(true)} type="button">
          이전 공고 확인하기<RightArrowIcon aria-hidden className="size-4" />
        </button>
      </div>
      {open ? <CorrectionRoundDialog items={items} returnTo={returnTo} onClose={() => setOpen(false)} /> : null}
    </section>
  );
}

function CorrectionRoundDialog({ items, returnTo, onClose }: { readonly items: readonly CorrectionRound[]; readonly returnTo: string; readonly onClose: () => void }) {
  const router = useRouter();
  const current = items.find((item) => item.current)?.bidNoticeId;
  const [selected, setSelected] = useState(current ?? items[0].bidNoticeId);

  return (
    <ReferenceDialog
      variant="form"
      footerGap={48}
      title={"변경되기 전,\n입찰공고들을 모아뒀어요!"}
      onClose={onClose}
      footer={<>
        <button className="bg-grayscale-50 text-grayscale-600" onClick={onClose} type="button">닫기</button>
        <ActionButton
          disabled={selected === current}
          onClick={() => {
            onClose();
            router.push(`/bids/${selected}?${new URLSearchParams({ returnTo }).toString()}`);
          }}
        >
          입찰공고 확인하기
        </ActionButton>
      </>}
    >
      <fieldset className="max-h-[260px] space-y-2 overflow-y-auto rounded-xl bg-grayscale-50 p-4">
        <legend className="sr-only">정정 차수</legend>
        {items.map((item) => (
          <label className="flex h-14 cursor-pointer items-center gap-2 rounded-lg bg-white px-4 text-grayscale-900" key={item.bidNoticeId}>
            <span className="relative size-6 shrink-0">
              <input
                checked={selected === item.bidNoticeId}
                className="peer absolute inset-0 cursor-pointer opacity-0"
                name="correction-round"
                onChange={() => setSelected(item.bidNoticeId)}
                type="radio"
              />
              <Image alt="" className="pointer-events-none rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-primary-400" height={24} loading="eager" src={`/icon/24dp/check_circle${selected === item.bidNoticeId ? "" : "_unselected"}.svg`} unoptimized width={24} />
            </span>
            <span className="text-base font-semibold leading-[22px]">{correctionRoundLabel(item.bidNtceOrd)}</span>
            {item.current ? <span className="rounded bg-primary-100 px-1.5 text-xs font-medium leading-5 text-primary-400">현재 보는 공고</span> : null}
            <span className="ml-auto text-sm font-medium leading-5">{formatDate(item.noticeChangedAt ?? item.noticePublishedAt)}</span>
          </label>
        ))}
      </fieldset>
    </ReferenceDialog>
  );
}

/** 차수 "000"은 최초 공고, 나머지 숫자 차수는 "N차 정정"이다. 숫자가 아닌 차수는 원문 그대로 보여 준다. */
export function correctionRoundLabel(bidNtceOrd: string): string {
  if (!/^\d+$/.test(bidNtceOrd)) return `${bidNtceOrd}차 입찰공고`;
  const round = Number(bidNtceOrd);
  return round === 0 ? "최초 입찰공고" : `${round}차 정정 입찰공고`;
}
