import { ReferenceDialog } from "@/components/ui/reference-dialog";

const terms = [
  { name: "기초금액", body: "발주기관이 먼저 공개하는 기준 금액이에요. 예비가격을 이 금액의 ±2%나 ±3% 안에서 만들어요." },
  { name: "예비가격", body: "예정가격을 정하려고 만든 금액 15개예요. 업체마다 번호를 2개씩 고르고, 가장 많이 고른 4개가 뽑혀요." },
  { name: "예정가격", body: "뽑힌 예비가격 4개의 평균이에요. 개찰할 때 정해져서 투찰 전에는 아무도 몰라요." },
  { name: "사정률", body: "예정가격이 기초금액의 몇 %인지예요. 기초금액과 같으면 100%이고, 0% 기준으로는 0이에요." },
  { name: "투찰률", body: "예정가격의 몇 %를 쓰는지예요. 적격심사를 통과하는 가장 낮은 값이 낙찰하한율이에요." },
  { name: "A값", body: "국민연금·건강보험료·안전관리비처럼 깎을 수 없게 정한 비용이에요. 공사에만 있어요." },
  { name: "낙찰하한가", body: "이보다 낮게 쓰면 탈락해요. 공사는 예정가격에서 A값을 빼고 투찰률을 곱한 다음 A값을 다시 더해요." },
  { name: "순공사원가", body: "재료비·노무비·경비와 그 부가가치세예요. 예정가격이 100억 원보다 적은 공사는 이 금액의 98%보다 낮게 써도 탈락해요." },
];

/** 투찰금액을 계산할 때 쓰는 말을 처음 보는 사람에게 설명한다. */
export function BidPriceTermsDialog({ onClose }: { readonly onClose: () => void }) {
  return (
    <ReferenceDialog onClose={onClose} title="투찰금액을 계산할 때 쓰는 말" variant="flow">
      <dl className="space-y-4">
        {terms.map((term) => (
          <div className="sm:grid sm:grid-cols-[88px_1fr] sm:gap-4" key={term.name}>
            <dt className="text-base font-semibold leading-6 text-grayscale-800">{term.name}</dt>
            <dd className="mt-1 text-sm font-medium leading-5 text-grayscale-600 sm:mt-0.5">{term.body}</dd>
          </div>
        ))}
      </dl>
    </ReferenceDialog>
  );
}
