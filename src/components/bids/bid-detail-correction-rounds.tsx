"use client";

import { useState } from "react";

import { RightArrowIcon } from "@/components/icons";
import Image from "@/components/ui/figma-image";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import type { BidNoticeCorrectionRoundListApiResponse } from "@/data/bids/detail-api-types";
import { loadBidNoticeCorrectionRounds } from "@/data/bids/detail-reader";
import { useRouter } from "@/lib/fixture-aware-router";

import { BidDetailState } from "./bid-detail-layout";
import { formatDate } from "./bid-detail-presentation";
import { useBidSection } from "./bid-detail-sections";

export type CorrectionRound = Pick<
  BidNoticeCorrectionRoundListApiResponse["items"][number],
  "bidNoticeId" | "bidNtceOrd" | "noticeChangedAt" | "noticePublishedAt"
>;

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
  const router = useRouter();

  if (rounds.error && !rounds.data) {
    return <section className={card}><BidDetailState label="정정 이력을 불러오지 못했어요." onRetry={rounds.retry} /></section>;
  }
  const items = rounds.data?.items ?? [];
  if (items.length < 2) return null;

  return (
    <CorrectionRoundHistory
      items={items}
      current={items.find((item) => item.current) ?? items[0]}
      onSelect={({ bidNoticeId }) => router.push(`/bids/${bidNoticeId}?${new URLSearchParams({ returnTo })}`)}
    />
  );
}

export function CorrectionRoundHistory({ items, current, initiallyOpen = false, onSelect }: {
  readonly items: readonly CorrectionRound[];
  readonly current: CorrectionRound;
  readonly initiallyOpen?: boolean;
  readonly onSelect: (round: CorrectionRound) => void;
}) {
  const latest = items[0];
  const historical = current.bidNoticeId !== latest.bidNoticeId;
  const [open, setOpen] = useState(initiallyOpen);

  return (
    <section className={card} aria-label="정정 이력">
      <div className="flex h-8 items-center justify-between">
        <p className="flex gap-0.5 text-lg font-bold leading-[25px] text-[#343a40]">
          <span>이 입찰공고, </span><span><span className="text-primary-400">{items.length - 1}</span>번이나 바뀌었어요!</span>
        </p>
        <button
          className="flex h-8 items-center gap-1 rounded-lg px-3 text-sm font-medium leading-5 text-grayscale-600 hover:bg-grayscale-50"
          onClick={() => historical ? onSelect(latest) : setOpen(true)}
          type="button"
        >
          {historical ? "최근 입찰공고 보기" : "이전 입찰공고 확인하기"}<RightArrowIcon aria-hidden className="size-4" />
        </button>
      </div>
      {historical ? (
        <div className="mt-2.5 flex min-h-12 items-center gap-2.5 rounded-lg bg-[#fff9ef] px-3 text-sm font-semibold leading-5 text-grayscale-700">
          <Image alt="" className="shrink-0" height={24} loading="eager" src="/icon/24dp/warning.svg" unoptimized width={24} />
          <span>현재 {correctionRoundLabel(current.bidNtceOrd)}{roundDate(current).note} 내용을 보고 있어요.</span>
        </div>
      ) : null}
      {open ? <CorrectionRoundDialog items={items} onSelect={onSelect} onClose={() => setOpen(false)} /> : null}
    </section>
  );
}

function roundDate(round: CorrectionRound) {
  const original = /^0+$/.test(round.bidNtceOrd);
  const date = formatDate(original ? round.noticePublishedAt : round.noticeChangedAt);
  const note = date === "-" ? "" : `(${date} ${original ? "게시" : "변경"})`;
  return { date, note };
}

function CorrectionRoundDialog({ items, onSelect, onClose }: {
  readonly items: readonly CorrectionRound[];
  readonly onSelect: (round: CorrectionRound) => void;
  readonly onClose: () => void;
}) {
  const [selected, setSelected] = useState(items[0]);

  return (
    <ReferenceDialog
      variant="form"
      titleClassName="!text-[#343a40]"
      panelClassName="!rounded-[20px] [&>button]:text-grayscale-700"
      footerGap={48}
      title={"변경되기 전,\n입찰공고들을 모아뒀어요!"}
      onClose={onClose}
      footer={<>
        <button className="bg-grayscale-50 text-grayscale-600" onClick={onClose} type="button">닫기</button>
        <button
          type="button"
          className="bg-primary-400 text-white disabled:cursor-not-allowed disabled:bg-[#adcdfb]"
          disabled={selected.bidNoticeId === items[0].bidNoticeId}
          onClick={() => {
            onClose();
            onSelect(selected);
          }}
        >
          입찰공고 확인하기
        </button>
      </>}
    >
      <fieldset aria-label="정정 차수" className="max-h-[260px] space-y-2 overflow-y-auto [scrollbar-width:none] rounded-xl bg-grayscale-50 p-4">
        {items.map((item) => (
          <label className="flex h-14 cursor-pointer items-center gap-2 rounded-lg bg-white px-4 text-[#343a40]" key={item.bidNoticeId}>
            <span className="relative size-6 shrink-0">
              <input
                aria-current={item.bidNoticeId === items[0].bidNoticeId || undefined}
                checked={selected.bidNoticeId === item.bidNoticeId}
                className="peer absolute inset-0 cursor-pointer opacity-0"
                name="correction-round"
                onChange={() => setSelected(item)}
                type="radio"
              />
              <RoundCheck checked={selected.bidNoticeId === item.bidNoticeId} />
            </span>
            <span className="text-base font-semibold leading-[22px]">{correctionRoundLabel(item.bidNtceOrd)}</span>
            <span className="ml-auto text-sm font-medium leading-5">{roundDate(item).date}</span>
          </label>
        ))}
      </fieldset>
    </ReferenceDialog>
  );
}

function RoundCheck({ checked }: { checked: boolean }) {
  const className = "pointer-events-none rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-primary-400";
  if (checked) {
    return <Image alt="" className={className} height={24} loading="eager" src="/icon/24dp/check_circle.svg" unoptimized width={24} />;
  }

  // 정정 이력은 공용 check_circle_unselected와 같은 모양에 흰색 체크를 쓴다.
  return (
    <svg aria-hidden className={className} width="24" height="24" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="10" className="fill-grayscale-100" />
      <path fill="white" fillRule="evenodd" clipRule="evenodd" d="M14.8436 9.29541C15.2416 8.90536 15.8866 8.90088 16.2897 9.28604C16.6995 9.67803 16.7042 10.3243 16.2991 10.722L11.8288 15.1048C11.6593 15.271 11.4374 15.3725 11.203 15.3954L11.1014 15.4001C10.8304 15.4001 10.5681 15.2949 10.3741 15.1048L7.30063 12.0915C6.89538 11.6938 6.90089 11.0476 7.31079 10.6556C7.71392 10.2708 8.35828 10.2749 8.7561 10.6649L11.1006 12.9649L14.8436 9.29541ZM7.63423 10.904C7.61777 10.9168 7.60193 10.9307 7.58657 10.9454L7.5436 10.9907C7.55697 10.9751 7.57134 10.96 7.58657 10.9454C7.61742 10.9159 7.65082 10.8901 7.68579 10.8681L7.63423 10.904ZM15.567 9.4001C15.7279 9.39904 15.8888 9.45788 16.0124 9.57588C16.074 9.63488 16.121 9.70287 16.1522 9.77588C16.1288 9.72098 16.0968 9.66882 16.0561 9.6212C16.0426 9.60543 16.0285 9.58978 16.0131 9.5751C15.9823 9.54561 15.9489 9.5198 15.9139 9.49776C15.8088 9.43164 15.6878 9.39918 15.567 9.4001Z" />
    </svg>
  );
}

/** 차수 "000"은 최초 공고, 나머지 숫자 차수는 "N차 정정"이다. 숫자가 아닌 차수는 원문 그대로 보여 준다. */
export function correctionRoundLabel(bidNtceOrd: string): string {
  if (!/^\d+$/.test(bidNtceOrd)) return `${bidNtceOrd}차 입찰공고`;
  const round = Number(bidNtceOrd);
  return round === 0 ? "최초 입찰공고" : `${round}차 정정 입찰공고`;
}

/** 공고 제목 아래 배지. 차수를 알 수 없는 정정 공고는 "정정"으로만 표시한다. */
export function correctionBadgeLabel(bidNtceOrd: string): string {
  const round = Number(bidNtceOrd);
  return Number.isInteger(round) && round > 0 ? `${round}차 정정` : "정정";
}
