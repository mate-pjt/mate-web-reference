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

/** 사정률은 현장에서 100% 기준과 0% 기준을 섞어 쓴다. 둘을 함께 적는다. 예: 99.6649% (-0.3351%) */
export function formatRate(rate: number): string {
  const gap = rate - 100;
  return `${rate.toFixed(4)}% (${gap >= 0 ? "+" : ""}${gap.toFixed(4)}%)`;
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

/** 이번 추첨에서 업체가 놓인 자리를 짧게 적는다. */
export function formatOpeningResult(company: OpeningCompany): string {
  if (company.position === "BELOW_MINIMUM") return company.belowMinimumOrder ? `미달 ${formatCount(company.belowMinimumOrder)}번째` : "하한선 미달";
  if (company.position === "ABOVE_PLANNED_PRICE") return "예가 초과";
  return company.openingRank ? `${formatCount(company.openingRank)}위` : "-";
}
