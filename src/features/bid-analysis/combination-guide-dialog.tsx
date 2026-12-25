import { ReferenceDialog } from "@/components/ui/reference-dialog";

const EXAMPLE_DRAW = [3, 5, 7, 11];

const steps = [
  { title: "예정가격은 추첨으로 정해져요", body: "예비가격 15개 중 4개를 뽑아 평균을 내요. 뽑는 방법은 모두 1,365가지예요." },
  { title: "예정가격이 달라지면 1순위도 달라져요", body: "예정가격으로 탈락선을 정해요. 탈락선보다 낮거나 예정가격보다 높으면 탈락하고, 남은 업체 중 가장 낮은 금액이 1순위예요." },
  { title: "1,365가지를 모두 세어 봐요", body: "그중 내 금액이 1순위가 되는 수가 1순위 조합이에요. 1,365로 나누면 1순위가 될 확률이에요. 같은 금액을 넣은 업체가 있으면 추첨으로 정하니 그 업체 수로 한 번 더 나눠요." },
  { title: "평균과 비교해요", body: "업체가 100곳이면 평균 확률은 1%예요. 내 확률이 3%라면 평균보다 3배 유리한 금액을 넣은 거예요." },
];

/** 1순위 조합과 평균 대비 배율을 처음 보는 사람에게 설명한다. */
export function CombinationGuideDialog({ onClose }: { readonly onClose: () => void }) {
  return (
    <ReferenceDialog onClose={onClose} title="1순위 조합이 뭐예요?" variant="flow">
      <div aria-label="예비가격 15개 중 3, 5, 7, 11번을 뽑은 예" className="mb-6 grid grid-cols-5 gap-2 rounded-xl bg-grayscale-50 p-4 sm:grid-cols-[repeat(15,minmax(0,1fr))]" role="img">
        {Array.from({ length: 15 }, (_, index) => index + 1).map((number) => (
          <span className={`grid h-8 place-items-center rounded-lg text-sm font-semibold leading-5 ${EXAMPLE_DRAW.includes(number) ? "bg-primary-400 text-white" : "bg-white text-grayscale-600"}`} key={number}>{number}</span>
        ))}
      </div>
      <ol className="space-y-5 break-keep">
        {steps.map((step, index) => (
          <li className="flex gap-3" key={step.title}>
            <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-100 text-sm font-semibold leading-5 text-primary-500">{index + 1}</span>
            <div>
              <p className="text-base font-semibold leading-6 text-grayscale-800">{step.title}</p>
              <p className="mt-1 text-sm font-medium leading-5 text-grayscale-600">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-6 break-keep rounded-xl bg-grayscale-50 p-4 text-sm font-medium leading-5 text-grayscale-700">조합이 많아도 이번 추첨에서 떨어질 수 있고, 적어도 1순위가 될 수 있어요. 한 번의 결과보다 여러 공고에서 유리한 금액을 꾸준히 넣는 게 중요해요.</p>
    </ReferenceDialog>
  );
}
