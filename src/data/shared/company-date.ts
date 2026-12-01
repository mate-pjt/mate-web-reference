const companyDateParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** Backend timestamps are shown consistently in the company's Korean UI timezone. */
export function formatCompanyDate(value: string | null, style: "date" | "date-time" | "korean" = "date"): string {
  if (!value) return "미제공";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  const parts = Object.fromEntries(companyDateParts.formatToParts(date).map(part => [part.type, part.value]));
  if (style === "korean") return `${parts.year}년 ${Number(parts.month)}월 ${Number(parts.day)}일`;
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  return style === "date-time" ? `${day} ${parts.hour}:${parts.minute}` : day;
}
