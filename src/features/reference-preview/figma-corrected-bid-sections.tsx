import FigmaImage from "@/components/ui/figma-image";

const card = "rounded-[20px] bg-white p-6 text-[#343A40] shadow-[0_0_24px_#F1F3F5]";
const amountTitle = "mb-6 text-lg font-bold leading-[22px]";

export function CorrectedBidAmounts({ compactMoney }: { compactMoney: boolean }) {
  const amount = compactMoney ? "10억 원" : "1,000,000,000원";
  return (
    <div className="grid grid-cols-2 gap-4">
      <section aria-label="금액정보" className={card}>
        <h2 className={amountTitle}>금액정보</h2>
        <dl className="space-y-4 text-base font-semibold leading-[22px] [&_dt]:text-sm [&_dt]:font-medium [&_dt]:leading-5 [&_dt]:text-grayscale-700">
          <div><dt>배정예산</dt><dd className="mt-0.5">{amount}</dd></div>
          <div><dt>추정가격</dt><dd className="mt-0.5 text-primary-600">{amount}</dd></div>
          <div><dt>예가결정방법</dt><dd className="mt-1">복수예가</dd></div>
        </dl>
      </section>
      <section aria-label="입찰정보" className={card}>
        <h2 className={amountTitle}>입찰정보</h2>
        <dl className="space-y-2.5 text-base font-medium leading-[22px] text-grayscale-700">
          <div className="py-[14.5px]">
            <dt>기초금액</dt>
            <dd className="mt-0.5 text-lg font-bold leading-[25px] text-primary-400">{amount}</dd>
          </div>
          <div className="py-[14.5px]">
            <dt>낙찰하한율</dt>
            <dd className="mt-0.5 text-lg font-bold leading-[25px] text-[#343A40]">89.745%</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

const conditions = [
  { label: "계약방법", values: ["일반경쟁"] },
  { label: "낙찰자결정방법", values: ["수의시담"] },
  { label: "지역제한", values: ["대전광역시"] },
  { label: "업종", values: ["토목", "건축", "토건", "전기", "지반조성 · 포장", "실내건축", "금속창호 · 지붕건축물", "도장 · 습식 · 방수 · 석공", "..."] },
];

export function CorrectedBidConditions() {
  return (
    <section aria-label="입찰조건" className="rounded-2xl bg-white p-6 shadow-[0_0_24px_#F1F3F5]">
      <h2 className="mb-6 text-lg font-bold leading-[25px] text-[#343A40]">입찰조건</h2>
      <dl className="grid grid-cols-2 gap-2.5">
        {conditions.map(({ label, values }, index) => (
          <div key={label} className="rounded-xl bg-grayscale-50 p-4">
            <dt className={`text-sm font-medium leading-5 text-grayscale-700 ${index < 2 ? "mb-5" : "mb-4"}`}>{label}</dt>
            <dd className="flex flex-wrap gap-1 text-xs font-medium leading-[17px] text-primary-400">
              {values.map(value => (
                <span key={value} className="rounded bg-primary-100 px-1.5 py-0.5">{value}</span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function CorrectedBidOriginal() {
  return (
    <section aria-label="공고원문" className={card}>
      <h2 className="mb-6 text-lg font-bold leading-[25px]">공고원문</h2>
      <div className="flex justify-center rounded-xl bg-grayscale-50">
        <FigmaImage src="/figma/bid-correction-original.png" alt="공동주택 현관자동문 설치 공사업체 선정 입찰공고" width={498} height={703} unoptimized />
      </div>
    </section>
  );
}
