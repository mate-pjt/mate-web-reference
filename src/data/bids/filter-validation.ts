import type { PersonalBidNoticeFilterValues } from "./contracts";

export function validateBidFilter(filter: PersonalBidNoticeFilterValues): string | null {
  for (const value of [filter.dateFrom, filter.dateTo]) {
    if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) return "올바른 날짜를 입력해 주세요.";
  }
  if (filter.dateFrom && filter.dateTo && filter.dateFrom > filter.dateTo) return "시작일은 종료일보다 늦을 수 없어요.";
  if ((filter.dateFrom || filter.dateTo) && !filter.dateType) return "기간의 기준을 선택해 주세요.";
  if ([filter.amountMin, filter.amountMax].some(value => value !== null && (!Number.isSafeInteger(value) || value < 0))) return "금액은 0 이상의 정수로 입력해 주세요.";
  if (filter.amountMin !== null && filter.amountMax !== null && filter.amountMin > filter.amountMax) return "최소 금액은 최대 금액보다 클 수 없어요.";
  if ((filter.amountMin !== null || filter.amountMax !== null) && !filter.amountType) return "금액의 기준을 선택해 주세요.";
  if (filter.regionOnly && filter.regionCodes.length === 0) return "지역을 먼저 선택해 주세요.";
  return null;
}
