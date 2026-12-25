"use client";

import { useState } from "react";
import { ActionButton } from "@/components/ui/reference-controls";
import { constructionStandards, requiredBidRate, requiredPriceScore, type QualificationScore } from "@/data/bid-analysis/qualification-score";
import { NumberField } from "./number-field";

const CUSTOM = "custom";

/** 적격심사 점수로 통과에 필요한 가장 낮은 투찰률을 구해 계산기에 넣는다. */
export function QualificationPanel({ isConstruction, estimatedPrice, onApply }: {
  readonly isConstruction: boolean;
  readonly estimatedPrice: number | null;
  readonly onApply: (rate: number) => void;
}) {
  const suggested = isConstruction ? constructionStandards.find((standard) => estimatedPrice !== null && estimatedPrice < standard.below) : undefined;
  const [selected, setSelected] = useState(suggested?.key ?? CUSTOM);
  const [score, setScore] = useState<QualificationScore>(scoreOf(suggested ?? constructionStandards[1]));
  const rate = requiredBidRate(score);
  const choose = (key: string) => {
    const standard = constructionStandards.find((candidate) => candidate.key === key);
    setSelected(key);
    if (standard) setScore(scoreOf(standard));
  };
  const change = (field: keyof QualificationScore) => (value: number | null) => setScore({ ...score, [field]: value ?? 0 });
  return (
    <div className="mt-4 rounded-xl border border-grayscale-200 p-4">
      {isConstruction ? (
        <div aria-label="추정가격" className="mb-4 flex flex-wrap gap-2" role="group">
          {[...constructionStandards, { key: CUSTOM, label: "직접 입력" }].map(({ key, label }) => (
            <button aria-pressed={selected === key} className={`h-9 rounded-lg px-3 text-sm font-semibold leading-5 ${selected === key ? "bg-primary-100 text-primary-500" : "bg-grayscale-50 text-grayscale-600"}`} key={key} onClick={() => choose(key)} type="button">{label}</button>
          ))}
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {selected === CUSTOM ? (
          <>
            <NumberField label="가격 배점" onChange={change("priceScore")} unit="점" value={score.priceScore} />
            <NumberField label="계수" onChange={change("coefficient")} unit="배" value={score.coefficient} />
            <NumberField label="통과 점수" onChange={change("passScore")} unit="점" value={score.passScore} />
          </>
        ) : (
          <dl className="col-span-2 grid grid-cols-3 gap-2 rounded-lg bg-grayscale-50 px-4 py-3 md:col-span-3">
            {[["가격 배점", `${score.priceScore}점`], ["계수", `${score.coefficient}`], ["통과 점수", `${score.passScore}점`]].map(([label, value]) => <div key={label}><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 text-base font-semibold leading-[22px] text-grayscale-800">{value}</dd></div>)}
          </dl>
        )}
        <NumberField decimals={2} label="가격이 아닌 점수" onChange={change("otherScore")} unit="점" value={score.otherScore} />
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm font-medium leading-5 text-grayscale-700">
          {rate === null ? "가격에서 만점을 받아도 통과 점수에 못 미쳐요." : <>가격에서 {Number(requiredPriceScore(score).toFixed(2))}점을 받아야 해요. 투찰률이 <strong className="font-semibold text-primary-500">{rate}%</strong> 이상이면 통과해요.</>}
        </p>
        <ActionButton disabled={rate === null} onClick={() => rate !== null && onApply(rate)} tone="secondary">이 투찰률 쓰기</ActionButton>
      </div>
    </div>
  );
}

function scoreOf({ passScore, priceScore, coefficient }: Omit<QualificationScore, "otherScore">): QualificationScore {
  return { passScore, priceScore, coefficient, otherScore: 100 - priceScore };
}
