import type { Bid, BidKind, PublicBidListRow } from "@/types/bid";

export type BidView = "all" | "closing" | "result" | "recommended";

export type BidFilters = {
  readonly category?: BidKind;
  readonly region?: string;
  readonly industry?: string;
  readonly contract?: string;
  readonly agency?: string;
  readonly period?: string;
  readonly amount?: string;
};

export type BidListQuery = BidFilters & {
  readonly view: BidView;
  readonly query: string;
  readonly page: number;
  readonly size: number;
};

export type BidListResult = {
  readonly items: readonly Bid[];
  readonly totalCount: number;
  readonly page: number;
  readonly size: number;
};

export type BidFilterOptions = {
  readonly regions: readonly string[];
  readonly industries: readonly string[];
  readonly contractMethods: readonly string[];
};

export interface BidReader {
  getHomeBids(): Promise<readonly Bid[]>;
  getBidList(query: BidListQuery): Promise<BidListResult>;
  getBidDetail(bidId: string): Promise<Bid | null>;
  getFilterOptions(): Promise<BidFilterOptions>;
}

export type PublicBidListView = "ALL" | "CLOSING_SOON" | "RESULT";

export type PublicBidListSort =
  | "noticePublishedAt,desc"
  | "bidCloseAt,asc"
  | "openAt,desc";

export type PublicBidDateType =
  | "BID_BEGIN"
  | "PARTICIPATION_DEADLINE"
  | "BID_CLOSE";

export type PublicBidAmountType = "BASE_PRICE" | "ESTIMATED_PRICE";

export type PublicBidJointContract = "ALL" | "REQUIRED" | "AVAILABLE";

export type PublicBidType = "CONSTRUCTION" | "SERVICE" | "GOODS";

export type PublicContractMethod =
  | "GENERAL"
  | "LIMITED"
  | "NOMINATION"
  | "PRIVATE"
  | "NEGOTIATED";

export type PublicBidListQuery = {
  readonly view: PublicBidListView;
  readonly sort: PublicBidListSort;
  readonly keyword?: string;
  readonly bidTypes: readonly PublicBidType[];
  readonly regionCodes: readonly string[];
  readonly industryCodes: readonly string[];
  readonly contractMethods: readonly PublicContractMethod[];
  readonly dateType?: PublicBidDateType;
  readonly dateFrom?: string;
  readonly dateTo?: string;
  readonly amountType?: PublicBidAmountType;
  readonly amountMin?: number;
  readonly amountMax?: number;
  readonly successfulBidAmountMin?: number;
  readonly successfulBidAmountMax?: number;
  readonly regionOnly: boolean;
  readonly jointContract: PublicBidJointContract;
  /** 화면과 URL에서 사용하는 1부터 시작하는 page 번호다. */
  readonly page: number;
  readonly size: 10 | 20 | 30;
};

export type PublicBidListResult = {
  readonly items: readonly PublicBidListRow[];
  readonly page: number;
  readonly size: number;
  readonly totalCount: number;
  readonly totalPages: number;
  readonly hasNext: boolean;
};

export type BidRegionOption = {
  readonly code: string;
  readonly name: string;
  readonly fullName: string;
  readonly parentCode: string | null;
  readonly depth: number;
};

export type BidIndustryOption = {
  readonly code: string;
  readonly name: string;
  readonly classificationCode: string | null;
  readonly classificationName: string | null;
  readonly categoryCodes: readonly string[];
};

export interface PublicBidReader {
  getBidList(query: PublicBidListQuery): Promise<PublicBidListResult>;
  getRegions(): Promise<readonly BidRegionOption[]>;
  getIndustries(keyword?: string): Promise<readonly BidIndustryOption[]>;
}

export type PersonalBidNoticeFilterSource =
  | "SAVED"
  | "COMPANY_DEFAULT"
  | "EMPTY_DEFAULT";

/** Backend에 저장되는 개인 필터 전체 snapshot이다. */
export type PersonalBidNoticeFilterValues = {
  readonly bidTypes: readonly PublicBidType[];
  readonly regionCodes: readonly string[];
  readonly industryCodes: readonly string[];
  readonly contractMethods: readonly PublicContractMethod[];
  readonly dateType: PublicBidDateType | null;
  readonly dateFrom: string | null;
  readonly dateTo: string | null;
  readonly amountType: PublicBidAmountType | null;
  readonly amountMin: number | null;
  readonly amountMax: number | null;
  readonly regionOnly: boolean;
  readonly jointContract: PublicBidJointContract;
};

export type PersonalBidNoticeFilterSnapshot = {
  readonly source: PersonalBidNoticeFilterSource;
  readonly version: number | null;
  readonly canImportCompany: boolean;
  readonly filter: PersonalBidNoticeFilterValues;
};

export const personalBidNoticeFilterFields = [
  "bidTypes",
  "regionCodes",
  "industryCodes",
  "contractMethods",
  "dateType",
  "dateFrom",
  "dateTo",
  "amountType",
  "amountMin",
  "amountMax",
  "regionOnly",
  "jointContract",
] as const;

export type PersonalBidNoticeFilterField =
  (typeof personalBidNoticeFilterFields)[number];

/**
 * URL에 실제로 적힌 필드만 Backend 개인 기본값보다 우선한다.
 * filter는 완전한 값이고 fields가 URL에서 명시된 항목을 구분한다.
 */
export type ExplicitPersonalBidNoticeFilter = {
  readonly fields: readonly PersonalBidNoticeFilterField[];
  readonly filter: PersonalBidNoticeFilterValues;
};

/** 개인 필터에 저장하지 않는 목록 URL 상태다. */
export type PublicBidListUrlState = {
  readonly view: PublicBidListView;
  readonly sort: PublicBidListSort;
  readonly keyword?: string;
  readonly successfulBidAmountMin?: number;
  readonly successfulBidAmountMax?: number;
  readonly page: number;
  readonly size: 10 | 20 | 30;
  readonly explicitFilter: ExplicitPersonalBidNoticeFilter;
};
