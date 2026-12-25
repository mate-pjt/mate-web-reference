import type { ReactNode } from "react";
import { BidDetailState } from "@/components/bids/bid-detail-layout";
import Link from "@/components/ui/fixture-link";

export type AnalysisColumn<Row> = {
  readonly label: string;
  /** Tailwind 폭 클래스. 비우면 남는 폭을 쓴다. */
  readonly width?: string;
  readonly align?: "left" | "center" | "right";
  /** 휴대폰에서는 감춘다. 감춘 내용은 첫 칸 아래에 적는다. */
  readonly wideOnly?: boolean;
  readonly cell: (row: Row) => ReactNode;
};

const alignment = { left: "text-left", center: "text-center", right: "text-right" } as const;

/** 분석 화면의 표. 휴대폰에서는 고정 폭을 풀고 글을 여러 줄로 적어 앞쪽 열이 한 화면에 들어오게 한다. */
export function AnalysisTable<Row>({ caption, columns, rows, keyOf, minWidth }: {
  readonly caption: string;
  readonly columns: readonly AnalysisColumn<Row>[];
  readonly rows: readonly Row[];
  /** 한 공고에 개찰 회차가 여러 개면 같은 값이 여러 줄에 나올 수 있다. */
  readonly keyOf: (row: Row) => string | number;
  readonly minWidth: string;
}) {
  const styleOf = ({ align = "right", wideOnly }: AnalysisColumn<Row>) => `max-sm:whitespace-normal max-sm:break-keep max-sm:px-1 max-sm:py-2 max-sm:first:pl-2 max-sm:last:pr-2 sm:px-3 ${alignment[align]} ${wideOnly ? "max-sm:hidden" : ""}`;
  if (rows.length === 0) return <BidDetailState label="보여 드릴 자료가 없어요." />;
  return (
    <div className="relative overflow-x-auto">
      <table className={`w-full border-separate border-spacing-0 whitespace-nowrap text-sm font-semibold leading-5 text-grayscale-700 sm:table-fixed ${minWidth}`}>
        <caption className="sr-only">{caption}</caption>
        <colgroup className="max-sm:hidden">{columns.map((column) => <col className={column.width} key={column.label} />)}</colgroup>
        <thead className="h-[46px] text-grayscale-600">
          <tr>{columns.map((column) => <th className={`font-medium ${styleOf(column)}`} key={column.label} scope="col">{column.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr className="h-14 odd:[&>td]:bg-grayscale-50 [&>td:first-child]:rounded-l-lg [&>td:last-child]:rounded-r-lg" key={`${keyOf(row)}-${index}`}>
              {columns.map((column) => <td className={`sm:truncate ${styleOf(column)}`} key={column.label}>{column.cell(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 공고명 칸. 휴대폰에서 감춘 열의 내용(note)을 공고명 아래에 적는다. */
export function NoticeNameCell({ bidNoticeId, name, note }: { readonly bidNoticeId: number; readonly name: string; readonly note: string }) {
  return (
    <>
      <Link className="hover:text-primary-400 max-sm:line-clamp-2 max-sm:w-36 max-sm:wrap-anywhere" href={`/bids/${bidNoticeId}`} title={name}>{name}</Link>
      <span className="whitespace-pre-line font-medium text-grayscale-600 sm:hidden">{note}</span>
    </>
  );
}
