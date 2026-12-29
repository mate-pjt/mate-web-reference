import type { OpeningCompany } from "@/data/bid-analysis/opening-types";

const won = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });

/** 하한가처럼 소수가 남은 금액은 원 단위로 올려 보여 준다. 내림하면 화면에 적힌 금액으로 투찰했을 때 탈락한다. */
export function formatWon(value: number): string {
  return `${won.format(Math.ceil(value))}원`;
}

/** 개찰에서 정해진 예정가격은 0.01원 단위까지 있다. 올리지 않고 그대로 적는다. */
export function formatPlannedPrice(value: number): string {
  return `${value.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}원`;
}

export function formatCount(value: number): string {
  return won.format(value);
}

/** 확률을 더한 횟수처럼 소수가 있는 횟수를 적는다. 예: 1,215.3번 */
export function formatTimes(value: number): string {
  return `${value.toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}번`;
}

/** 사정률은 현장에서 100% 기준과 0% 기준을 섞어 쓴다. 둘을 함께 적는다. 예: 99.6649% (-0.3351%) */
export function formatRate(rate: number, digits = 4): string {
  return `${rate.toFixed(digits)}% (${formatRateGap(rate, digits)})`;
}

/** 0% 기준 사정률이다. 기초금액과 같으면 0이다. */
export function formatRateGap(rate: number, digits = 4): string {
  const gap = rate - 100;
  return `${gap >= 0 ? "+" : ""}${gap.toFixed(digits)}%`;
}

/** 0~1 확률을 %로 적는다. 작은 확률이 0%로 보이지 않게 자릿수를 늘린다. */
export function formatProbability(value: number): string {
  const percent = value * 100;
  if (percent === 0) return "0%";
  if (percent < 0.01) return "0.01% 미만";
  return `${percent.toFixed(percent < 1 ? 2 : 1)}%`;
}

export function formatMultiple(value: number): string {
  if (value === 0) return "0배";
  return `${value.toFixed(value < 0.1 ? 2 : 1)}배`;
}

/** 마감까지 남은 시간을 큰 단위 하나로 적는다. 예: 2일 남음, 5시간 남음 */
export function formatRemaining(closesAt: string, now: number): string {
  const minutes = Math.ceil((Date.parse(closesAt) - now) / 60_000);
  if (minutes <= 0) return "마감됨";
  if (minutes < 60) return `${minutes}분 남음`;
  return minutes < 24 * 60 ? `${Math.floor(minutes / 60)}시간 남음` : `${Math.floor(minutes / (24 * 60))}일 남음`;
}

/** 배율이 참여 업체 평균보다 나은지 고른다. 화면에 적는 숫자로 견주어, 1.1배라고 적고 비슷하다고 말하지 않게 한다. */
export function compareWithAverage(multiple: number): "BETTER" | "SIMILAR" | "WORSE" {
  if (formatMultiple(multiple) === formatMultiple(1)) return "SIMILAR";
  return multiple > 1 ? "BETTER" : "WORSE";
}

/** 목록에서 우리 회사 줄을 찾는다. 응답에 사업자번호가 없어서 금액으로 찾고, 같은 금액을 낸 곳이 더 있으면 업체명과 대표자명까지 같은 줄만 고른다. */
export function isSameCompany(company: OpeningCompany, mine: OpeningCompany | null): boolean {
  if (mine === null || company.bidAmount !== mine.bidAmount) return false;
  if (mine.sameAmountCompanyCount === 1) return true;
  return mine.companyName !== null && mine.ceoName !== null && company.companyName === mine.companyName && company.ceoName === mine.ceoName;
}

/** 업체명 뒤에 붙일 말을 받침에 맞춰 고른다. 끝의 괄호와 영문은 건너뛴다. 예: 대한건설이에요, 한빛(주)예요 */
export function copulaOf(name: string): "이에요" | "예요" {
  const last = /[가-힣](?=[^가-힣]*$)/.exec(name)?.[0] ?? "가";
  return (last.charCodeAt(0) - "가".charCodeAt(0)) % 28 === 0 ? "예요" : "이에요";
}

/** 이번 추첨에서 금액이 놓인 자리를 짧게 적는다. */
export function formatOpeningPosition({ position, openingRank, belowMinimumOrder }: Pick<OpeningCompany, "position" | "openingRank"> & { readonly belowMinimumOrder?: number | null }): string {
  if (position === "BELOW_MINIMUM") return belowMinimumOrder ? `미달 ${formatCount(belowMinimumOrder)}번째` : "하한선 미달";
  if (position === "ABOVE_PLANNED_PRICE") return "예가 초과";
  return openingRank ? `${formatCount(openingRank)}위` : "-";
}

/** AI 투찰가처럼 실제로 내지 않은 금액이 놓였을 자리를 적는다. 같은 금액을 낸 업체가 있으면 1순위는 추첨으로 정하므로 1위라고 적지 않는다. */
export function formatExpectedPosition(outcome: Parameters<typeof formatOpeningPosition>[0] & { readonly sameAmountCompanyCount: number }): string {
  const place = formatOpeningPosition(outcome);
  if (outcome.openingRank === null || outcome.sameAmountCompanyCount === 1) return place;
  return outcome.openingRank === 1 ? "1위 추첨" : `공동 ${place}`;
}
