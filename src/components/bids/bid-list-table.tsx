import Link from "@/components/ui/fixture-link";

import { ResetIcon } from "@/components/icons";
import { Pagination } from "@/components/ui/pagination";
import type { BidNoticeAnalysis } from "@/data/bid-analysis/notice-analysis";
import type { PublicBidListView } from "@/data/bids/contracts";
import { formatExpectedPosition, formatWon } from "@/features/bid-analysis/format";
import type { PublicBidListRow } from "@/types/bid";

import { presentPublicBidListRow } from "./bid-list-presentation";

type BidListTableProps = {
  readonly bids: readonly PublicBidListRow[];
  readonly listHref: string;
  readonly onPageChange: (page: number) => void;
  readonly onReset: () => void;
  /** 개인 필터를 아직 저장할 수 없을 때 초기화가 주소에만 반영되지 않게 막는다. */
  readonly resetDisabled?: boolean;
  readonly page: number;
  readonly totalPages: number;
  readonly totalResults: number;
  readonly view: PublicBidListView;
  readonly detailBasePath?: string;
  readonly showPagination?: boolean;
  readonly centeredResultCount?: boolean;
  readonly plainFirstRow?: boolean;
  readonly headerLabels?: Partial<Record<"agency" | "contract" | "close" | "base" | "estimated", string>>;
  /** 넘기면 AI 투찰가 열을 붙인다. 아직 읽지 못한 공고는 비워 둔다. */
  readonly analyses?: ReadonlyMap<number, BidNoticeAnalysis>;
};

export function BidListTable({
  bids,
  listHref,
  onPageChange,
  onReset,
  resetDisabled = false,
  page,
  totalPages,
  totalResults,
  view,
  detailBasePath,
  showPagination = true,
  centeredResultCount = false,
  plainFirstRow = false,
  headerLabels = {},
  analyses,
}: BidListTableProps) {
  const showsResult = view === "RESULT";
  const rows = bids.map((bid) => {
    const row = presentPublicBidListRow(bid, listHref);
    return detailBasePath ? { ...row, detailHref: row.detailHref.replace(/^\/bids/, detailBasePath) } : row;
  });

  return (
    <>
      <div className="max-w-full overflow-x-auto">
        <table className="w-full min-w-[1800px] table-fixed border-separate border-spacing-0">
          <caption className="sr-only">입찰공고 검색 결과</caption>
          <colgroup>
            {/* Preserve the 1860px source proportions while allowing desktop
                scrollbar width to shrink the table within its 1800px minimum. */}
            <col style={{ width: `${168 / 1860 * 100}%` }} />
            <col style={{ width: `${(analyses ? 380 : 520) / 1860 * 100}%` }} />
            <col style={{ width: `${110 / 1860 * 100}%` }} />
            <col style={{ width: `${150 / 1860 * 100}%` }} />
            <col style={{ width: `${184 / 1860 * 100}%` }} />
            <col style={{ width: `${120 / 1860 * 100}%` }} />
            <col style={{ width: `${134 / 1860 * 100}%` }} />
            {showsResult ? (
              <>
                <col style={{ width: `${170 / 1860 * 100}%` }} />
                <col style={{ width: `${134 / 1860 * 100}%` }} />
                <col style={{ width: `${170 / 1860 * 100}%` }} />
              </>
            ) : (
              <>
                <col style={{ width: `${134 / 1860 * 100}%` }} />
                <col style={{ width: `${170 / 1860 * 100}%` }} />
                <col style={{ width: `${170 / 1860 * 100}%` }} />
              </>
            )}
            {analyses ? <col style={{ width: `${140 / 1860 * 100}%` }} /> : null}
          </colgroup>
          <thead className="text-grayscale-600 type-body-7">
            <tr className="h-[46px]">
              <HeaderCell align={centeredResultCount ? "center" : "left"}>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  검색된 공고 ∙ {totalResults.toLocaleString("ko-KR")} 건
                  <button
                    aria-label="검색 조건 초기화"
                    className={`inline-flex ${centeredResultCount ? "size-4" : "size-5"} items-center justify-center text-grayscale-500 hover:text-grayscale-700 disabled:opacity-40`}
                    disabled={resetDisabled}
                    onClick={onReset}
                    type="button"
                  >
                    <ResetIcon aria-hidden className="size-4" focusable="false" />
                  </button>
                </span>
              </HeaderCell>
              <HeaderCell><span className="sr-only">공고명</span></HeaderCell>
              <HeaderCell align="right">지역</HeaderCell>
              <HeaderCell align="right">{headerLabels.agency ?? "발주기관"}</HeaderCell>
              <HeaderCell align="right">업종</HeaderCell>
              <HeaderCell align="right">{headerLabels.contract ?? "계약방법"}</HeaderCell>
              {!showsResult && <HeaderCell align="right">공고일</HeaderCell>}
              <HeaderCell align="right">{showsResult ? "개찰일" : headerLabels.close ?? "입찰마감"}</HeaderCell>
              {showsResult ? (
                <>
                  <HeaderCell align="right">1순위 업체명</HeaderCell>
                  <HeaderCell align="right">투찰률</HeaderCell>
                  <HeaderCell align="right">낙찰금액</HeaderCell>
                </>
              ) : (
                <>
                  <HeaderCell align="right">{headerLabels.base ?? "기초금액(원)"}</HeaderCell>
                  <HeaderCell align="right">{headerLabels.estimated ?? "추정가격(원)"}</HeaderCell>
                </>
              )}
              {analyses ? <HeaderCell align="right">{showsResult ? "AI 투찰가 결과" : "AI 투찰가(원)"}</HeaderCell> : null}
            </tr>
          </thead>
          <tbody className="text-grayscale-700 type-body-6">
            {rows.map((row, index) => (
              <tr
                className={`h-20 leading-5 [&>td:first-child]:rounded-l-[8px] [&>td:last-child]:rounded-r-[8px] ${index % 2 === 0 && !(plainFirstRow && index === 0) ? "[&>td]:bg-grayscale-50" : "[&>td]:bg-white"}`}
                key={row.rowKey}
              >
                <Cell align="center">
                  <Link className="whitespace-nowrap text-grayscale-600 underline underline-offset-2 hover:text-primary-400" href={row.detailHref}>
                    {row.noticeNumber}
                  </Link>
                </Cell>
                <Cell>
                  <Link className="line-clamp-2 text-grayscale-700 hover:text-primary-400" href={row.detailHref}>
                    {row.cancelled && (
                      <span className="mr-2 inline-flex rounded-[6px] bg-red-50 px-2 py-0.5 text-red-600">취소</span>
                    )}
                    {row.title}
                  </Link>
                </Cell>
                <Cell align="right"><span className="break-keep">{row.region}</span></Cell>
                <Cell align="right">{row.agency}</Cell>
                <Cell align="right"><span className="block truncate">{row.industry}</span></Cell>
                <Cell align="right">
                  <span className="inline-flex rounded-[6px] bg-primary-100 px-2 py-1 text-primary-400">
                    {row.contractMethod}
                  </span>
                </Cell>
                {!showsResult && <Cell align="right">{row.publishedAt}</Cell>}
                <Cell align="right"><span className="whitespace-nowrap">{showsResult ? row.resultOpenAt : row.bidCloseAt}</span></Cell>
                {showsResult ? (
                  <>
                    <Cell align="right">{row.firstPlaceName}</Cell>
                    <Cell align="right">{row.firstPlaceBidRate}</Cell>
                    <Cell align="right" emphasized>{row.successfulBidAmount}</Cell>
                  </>
                ) : (
                  <>
                    <Cell align="right">{row.baseAmount}</Cell>
                    <Cell align="right" emphasized>{row.estimatedPrice}</Cell>
                  </>
                )}
                {analyses ? <Cell align="right">{row.cancelled ? "-" : presentForecast(analyses.get(bids[index].id), showsResult)}</Cell> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showPagination && <div className="mt-[30px] flex justify-center [&_[aria-current=page]]:text-grayscale-700">
        <Pagination onPageChange={onPageChange} page={page} totalPages={totalPages} />
      </div>}
    </>
  );
}

/** 개찰 전에는 추천 금액을, 개찰 뒤에는 그 금액이 몇 위였는지를 적는다. AI 투찰가가 없으면 -를 적고, 아직 읽지 못했으면 비워 둔다. */
function presentForecast(analysis: BidNoticeAnalysis | undefined, showsResult: boolean): string {
  if (!analysis) return "";
  if (!analysis.forecast) return "-";
  if (!showsResult) return formatWon(analysis.forecast.bidAmount);
  return analysis.forecast.result ? formatExpectedPosition({ ...analysis.forecast.result, belowMinimumOrder: null }) : "-";
}

function HeaderCell({
  align = "left",
  children,
}: {
  readonly align?: "left" | "center" | "right";
  readonly children: React.ReactNode;
}) {
  return (
    <th
      className={`px-2 font-medium ${align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left"}`}
      scope="col"
    >
      {children}
    </th>
  );
}

function Cell({
  align = "left",
  children,
  emphasized = false,
}: {
  readonly align?: "left" | "center" | "right";
  readonly children: React.ReactNode;
  readonly emphasized?: boolean;
}) {
  return (
    <td
      className={`px-2 align-middle ${align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left"} ${emphasized ? "text-primary-500" : ""}`}
    >
      {children}
    </td>
  );
}
