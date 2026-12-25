"use client";

import { useState } from "react";
import { ActionButton } from "@/components/ui/reference-controls";
import { type BidRateProblem, constructionStandards, requiredBidRate, requiredPriceScore, type QualificationScore, type QualificationStandard } from "@/data/bid-analysis/qualification-score";
import { NumberField } from "./number-field";

/** 아직 넣지 않은 값이 있는 점수 */
type ScoreDraft = { readonly [Field in keyof QualificationScore]: number | null };

const CUSTOM = "custom";
const customFields = [
  { field: "priceScore", label: "가격 배점", unit: "점" },
  { field: "coefficient", label: "계수", unit: "배" },
  { field: "baseRate", label: "기준 비율", unit: "%", placeholder: "예: 88" },
  { field: "passScore", label: "통과 점수", unit: "점" },
] as const;

const problems: Record<BidRateProblem, string> = {
  INVALID_COEFFICIENT: "계수는 0보다 커야 해요.",
  INVALID_BASE_RATE: "기준 비율은 0보다 크고 100 이하여야 해요.",
  CANNOT_PASS: "가격에서 만점을 받아도 통과 점수에 못 미쳐요.",
  NO_LIMIT: "이 값이면 투찰률이 0%여도 통과해요. 넣은 값을 다시 확인해 주세요.",
};

/** 적격심사 점수로 통과에 필요한 가장 낮은 투찰률을 구해 계산기에 넣는다. */
export function QualificationPanel({ isConstruction, estimatedPrice, onApply }: {
  readonly isConstruction: boolean;
  readonly estimatedPrice: number | null;
  readonly onApply: (rate: number) => void;
}) {
  const suggested = isConstruction ? constructionStandards.find((standard) => estimatedPrice !== null && estimatedPrice < standard.below) : undefined;
  const [selected, setSelected] = useState(suggested?.key ?? CUSTOM);
  const [score, setScore] = useState(() => draftOf(suggested));
  const required = isComplete(score) ? requiredBidRate(score) : null;
  const choose = (key: string) => {
    setSelected(key);
    setScore(draftOf(constructionStandards.find((standard) => standard.key === key)));
  };
  const change = (field: keyof QualificationScore) => (value: number | null) => setScore({ ...score, [field]: value });
  return (
    <div className="mt-4 rounded-xl border border-grayscale-200 p-4">
      {isConstruction ? (
        <div aria-label="추정가격" className="mb-4 flex flex-wrap gap-2" role="group">
          {[...constructionStandards, { key: CUSTOM, label: "직접 입력" }].map(({ key, label }) => (
            <button aria-pressed={selected === key} className={`h-9 rounded-lg px-3 text-sm font-semibold leading-5 ${selected === key ? "bg-primary-100 text-primary-500" : "bg-grayscale-50 text-grayscale-600"}`} key={key} onClick={() => choose(key)} type="button">{label}</button>
          ))}
        </div>
      ) : null}
      <div className={`grid grid-cols-2 gap-4 ${selected === CUSTOM ? "md:grid-cols-5" : "md:grid-cols-4"}`}>
        {selected === CUSTOM ? customFields.map(({ field, ...item }) => <NumberField key={field} {...item} onChange={change(field)} value={score[field]} />) : (
          <dl className="col-span-2 grid grid-cols-3 gap-2 rounded-lg bg-grayscale-50 px-4 py-3 md:col-span-3">
            {[["가격 배점", `${score.priceScore}점`], ["계수", `${score.coefficient}`], ["통과 점수", `${score.passScore}점`]].map(([label, value]) => <div key={label}><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 text-base font-semibold leading-[22px] text-grayscale-800">{value}</dd></div>)}
          </dl>
        )}
        <NumberField decimals={2} label="가격이 아닌 점수" onChange={change("otherScore")} unit="점" value={score.otherScore} />
      </div>
      <div className="mt-4 grid items-center justify-items-start gap-3 md:grid-cols-[1fr_auto]">
        <p aria-live="polite" className="text-sm font-medium leading-5 text-grayscale-700">
          <Answer isCustom={selected === CUSTOM} score={score} />
        </p>
        <ActionButton disabled={typeof required !== "number"} onClick={() => typeof required === "number" && onApply(required)} tone="secondary">이 투찰률 쓰기</ActionButton>
      </div>
    </div>
  );
}

/** 필요한 투찰률이나, 아직 구할 수 없는 이유를 적는다. */
function Answer({ score, isCustom }: { readonly score: ScoreDraft; readonly isCustom: boolean }) {
  if (!isComplete(score)) return isCustom ? "공고의 적격심사 기준을 보고 모두 넣어 주세요. 가격 산식이 60 − 4 × |88 − 투찰률|이면 배점은 60, 계수는 4, 기준 비율은 88이에요." : "가격이 아닌 점수를 넣어 주세요.";
  const rate = requiredBidRate(score);
  if (typeof rate !== "number") return problems[rate];
  return <>가격에서 {Number(requiredPriceScore(score).toFixed(2))}점을 받아야 해요. 통과하려면 투찰률이 <strong className="font-semibold text-primary-500">{rate}%</strong> 이상이어야 해요.</>;
}

/** 고른 기준의 값에 가격이 아닌 점수는 만점을 넣는다. 기준을 모르면 사용자가 확인하지 않은 값으로 계산하지 않게 모두 비운다. */
function draftOf(standard: QualificationStandard | undefined): ScoreDraft {
  if (!standard) return { passScore: null, priceScore: null, coefficient: null, baseRate: null, otherScore: null };
  const { passScore, priceScore, coefficient, baseRate } = standard;
  return { passScore, priceScore, coefficient, baseRate, otherScore: 100 - priceScore };
}

function isComplete(score: ScoreDraft): score is QualificationScore {
  return Object.values(score).every((value) => value !== null);
}
