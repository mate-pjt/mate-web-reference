import { figmaFrames } from "./figma-coverage";
import { readReferenceBids } from "./bids";
import type { PublicBidListView } from "@/data/bids/contracts";

export type BidFilterName = "type" | "region" | "industry" | "contract" | "date" | "amount";
export function bidFrameState(id?: string) {
  const frame = figmaFrames.find(item => item.id === id);
  const name = frame?.name ?? "1.0.0_목록";
  // 이 시안은 레이어 이름이 개찰이지만 화면 제목은 곧 마감되는 입찰공고다.
  const emptyClosing = id === "4070:66227";
  const view: PublicBidListView = emptyClosing ? "CLOSING_SOON" : name.startsWith("1.2.") ? "RESULT" : name.startsWith("1.1.") ? "CLOSING_SOON" : "ALL";
  const filters: [string, BidFilterName][] = [["공사", "type"], ["지역", "region"], ["업종", "industry"], ["계약방법", "contract"], ["기간", "date"], ["금액", "amount"]];
  return {
    view, custom: name.startsWith("1.3."), height: frame?.height ?? 1262,
    openFilter: name.includes("필터열림") ? filters.find(([label]) => name.includes(label))?.[1] : undefined,
    filtered: /acitve|empty|검색|맞춤|필터 일부/.test(name), empty: emptyClosing || name.includes("empty"), emptyClosing,
    search: name.includes("검색") && !name.includes("result"), history: name.includes("actvie_list"), typing: name.includes("typing"), result: !emptyClosing && name.includes("result"),
    matched: id === "2991:111897" || name.startsWith("1.3."), rematch: id === "2991:112500",
    signedOut: name.startsWith("1.1.") || name.startsWith("1.2."),
  };
}

// These values are Figma's presentation fixtures. API counts and filters remain server-owned.
export function readFigmaBidRows(count: number, searchResult = false, matched = false, generalOnly = false) {
  const base = readReferenceBids()[0];
  return Array.from({ length: count }, (_, index) => ({
    ...base, id: index + 1, rowKey: `figma-${index}`, noticeNumber: "R25BK01252718", noticeOrder: "000",
    noticeName: searchResult ? "대전보건대학교 혁신지원사업 학과 실내공사" : "대전보건대학교 혁신지원사업 학과 환경개선공사(시스템에어컨설치공사)",
    displayTitle: searchResult ? "대전보건대학교 혁신지원사업 학과 실내공사" : "대전보건대학교 혁신지원사업 학과 환경개선공사(시스템에어컨설치공사)",
    noticeAgencyName: "대전보건대학교", participationRegionDisplayName: "대전광역시",
    representativeIndustry: { ...base.representativeIndustry!, name: searchResult ? "금속창호 지붕 · 건축물 조립" : "지반조성ㆍ포장공사업" },
    contractMethod: (matched || generalOnly ? "GENERAL" : index === 0 ? "PRIVATE" : index === 2 ? "LIMITED" : "GENERAL") as "GENERAL" | "PRIVATE" | "LIMITED",
    noticePublishedAt: "2026-05-20T09:00:00+09:00", bidCloseAt: "2026-05-31T11:00:00+09:00", estimatedPrice: 1010072092000,
    row: { ...base.row, baseAmount: 1010072092000 },
    resultSummary: { ...base.resultSummary!, actualOpenAt: "2026-05-31T11:00:00+09:00", openingFirstPlace: { companyName: "(주)파인엠이에스", bidRate: 87.745 }, winnerName: "(주)파인엠이에스", successfulBidRate: 87.745, successfulBidAmount: 1010072092000 },
  }));
}
