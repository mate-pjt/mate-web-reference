"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import type { IndustrySearchItemResponse } from "@/data/company-onboarding/api-types";
import { searchIndustries } from "@/data/company-onboarding/client";

export function CompanyPrimaryIndustrySelection({
  accessToken,
  onBack,
  onConfirm,
  selected,
  requireIndustryId = false,
}: {
  readonly accessToken: string;
  readonly onBack: () => void;
  readonly onConfirm: (industry: IndustrySearchItemResponse) => void;
  readonly selected: IndustrySearchItemResponse | null;
  readonly requireIndustryId?: boolean;
}) {
  const [keyword, setKeyword] = useState("");
  const [items, setItems] = useState<readonly IndustrySearchItemResponse[]>([]);
  const [current, setCurrent] = useState<IndustrySearchItemResponse | null>(selected);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    const normalized = keyword.trim();
    if (!normalized || searching) return;
    setSearching(true);
    setError(null);
    try {
      const result = await searchIndustries(accessToken, normalized);
      setItems(result.items);
      setSearched(true);
    } catch {
      setError("업종을 검색하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSearching(false);
    }
  }

  return (
    <div>
      <h2 className="type-heading-7 text-grayscale-900">회사의 주력 업종을 선택해 주세요</h2>
      <p className="mt-3 type-body-8 text-grayscale-600">
        공개 정보만으로 주력 업종을 정하지 못해 등록 전에 한 번 확인이 필요해요.
      </p>

      <div className="mt-6 flex gap-3">
        <TextInput
          className="flex-1"
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void search();
            }
          }}
          onValueChange={(value) => {
            setKeyword(value);
            setError(null);
          }}
          placeholder="업종명 또는 업종코드"
          value={keyword}
        />
        <Button disabled={!keyword.trim() || searching} onClick={() => void search()} size="lg">
          {searching ? "검색 중" : "검색"}
        </Button>
      </div>

      {error ? <p className="mt-3 type-body-8 text-danger" role="alert">{error}</p> : null}
      <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-grayscale-200">
        {items.length > 0 ? items.map((industry) => (
          <button
            aria-pressed={current?.code === industry.code}
            className={`flex w-full items-start justify-between gap-4 border-b border-grayscale-100 px-4 py-4 text-left last:border-b-0 ${
              current?.code === industry.code ? "bg-primary-100" : "bg-white hover:bg-grayscale-50"
            }`}
            key={industry.code}
            onClick={() => setCurrent(industry)}
            type="button"
          >
            <span>
              <strong className="block type-body-7 text-grayscale-800">{industry.name}</strong>
              <span className="mt-1 block type-caption-3 text-grayscale-500">
                {industry.classificationName || "분류 미제공"}
              </span>
            </span>
            <span className="shrink-0 type-body-8 text-grayscale-600">{industry.code}</span>
          </button>
        )) : (
          <p className="px-4 py-10 text-center type-body-8 text-grayscale-500">
            {searched ? "검색 결과가 없어요." : "업종명이나 코드를 검색해 주세요."}
          </p>
        )}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button onClick={onBack} size="lg" variant="secondary">이전</Button>
        <Button disabled={!current || (requireIndustryId && (!Number.isSafeInteger(current.industryId) || current.industryId <= 0))} onClick={() => current && onConfirm(current)} size="lg">다음</Button>
      </div>
      {requireIndustryId && current && (!Number.isSafeInteger(current.industryId) || current.industryId <= 0) ? <p className="mt-3 type-body-8 text-danger" role="alert">선택한 업종의 식별정보를 확인하지 못했어요. 다시 검색해 주세요.</p> : null}
    </div>
  );
}
