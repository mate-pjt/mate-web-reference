import type {
  CompanyRegistrationSelection,
  PreferredBidNoticeAmountRange,
} from "./api-types";

export const preferredBidNoticeAmountOptions: readonly {
  readonly label: string;
  readonly value: PreferredBidNoticeAmountRange;
}[] = [
  { value: "BELOW_100_MILLION", label: "1억 원 미만" },
  { value: "FROM_100_MILLION_TO_500_MILLION", label: "1억 원 ~ 5억 원" },
  { value: "FROM_500_MILLION_TO_1_BILLION", label: "5억 원 ~ 10억 원" },
  { value: "FROM_1_BILLION_TO_5_BILLION", label: "10억 원 ~ 50억 원" },
  { value: "AT_LEAST_5_BILLION", label: "50억 원 이상" },
  { value: "ANY", label: "상관없어요" },
];

export function buildCompanyRegistrationSelection({
  positionName,
  preferredBidNoticeAmountRange,
  representative,
}: {
  readonly positionName: string;
  readonly preferredBidNoticeAmountRange: PreferredBidNoticeAmountRange | null;
  readonly representative: boolean | null;
}): CompanyRegistrationSelection | null {
  if (preferredBidNoticeAmountRange === null || representative === null) return null;
  if (representative) {
    return { preferredBidNoticeAmountRange, representative: true };
  }

  const normalizedPositionName = positionName.trim();
  if (!normalizedPositionName) return null;
  return {
    preferredBidNoticeAmountRange,
    representative: false,
    positionName: normalizedPositionName,
  };
}
