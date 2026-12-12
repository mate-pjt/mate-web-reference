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

/** 대표자 직급은 서버가 자동으로 지정하므로 팀원 직급으로 쓸 수 없다. */
export function positionNameError(value: string): string | null {
  const name = value.trim();
  if (!name) return "직급을 입력해 주세요.";
  if (name === "대표자") return "대표자는 위에서 대표자예요를 선택해 주세요.";
  if (name.length > 30 || /\p{Cc}/u.test(name)) return "직급은 제어 문자 없이 30자 이하로 입력해 주세요.";
  return null;
}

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

  if (positionNameError(positionName)) return null;
  return {
    preferredBidNoticeAmountRange,
    representative: false,
    positionName: positionName.trim(),
  };
}
