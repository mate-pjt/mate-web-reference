/** Whole KRW formatting without converting API decimal strings to Number. */
export function wholeKrw(value: number | string): bigint | null {
  if (typeof value === "number" && !Number.isSafeInteger(value)) return null;
  const text = String(value);
  return /^\d+$/.test(text) ? BigInt(text) : null;
}
export function amountInputLabel(value: number | string, { compactMan = false }: { compactMan?: boolean } = {}): string {
  const amount = wholeKrw(value);
  if (amount === null) return "정확한 금액을 확인해 주세요";
  if (amount === BigInt("0")) return "0원";
  const eok = amount / BigInt("100000000"), man = amount % BigInt("100000000") / BigInt("10000"), rest = amount % BigInt("10000");
  const manLabel = compactMan && man % BigInt("1000") === BigInt("0")
    ? `${man / BigInt("1000")}천만`
    : `${man.toLocaleString("ko-KR")}만`;
  return [eok ? `${eok.toLocaleString("ko-KR")}억` : "", man ? manLabel : "", rest ? rest.toLocaleString("ko-KR") : ""].filter(Boolean).join(" ") + " 원";
}
export function moneyLabel(value: number | string): string {
  const amount = wholeKrw(value);
  if (amount === null) return "금액 확인 필요";
  if (amount >= BigInt("100000000") && amount <= BigInt(Number.MAX_SAFE_INTEGER)) {
    const hundredths = (amount + BigInt("500000")) / BigInt("1000000");
    const fraction = (hundredths % BigInt("100")).toString().padStart(2, "0").replace(/0+$/, "");
    return `${(hundredths / BigInt("100")).toLocaleString("ko-KR")}${fraction ? `.${fraction}` : ""}억 원`;
  }
  return `${amount.toLocaleString("ko-KR")}원`;
}
