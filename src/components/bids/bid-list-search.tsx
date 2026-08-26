"use client";

import { useState } from "react";

import { SearchInput } from "@/components/ui/input";

type BidListSearchProps = {
  readonly initialValue: string;
  readonly onSearch: (query: string) => void;
  readonly placeholder?: string;
};

export function BidListSearch({ initialValue, onSearch, placeholder }: BidListSearchProps) {
  const [value, setValue] = useState(initialValue);

  function submit() {
    onSearch(value.trim());
  }

  return (
    <form
      className="relative w-[300px]"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <SearchInput
        aria-label="입찰공고 검색"
        className="h-9 w-full"
        onValueChange={setValue}
        placeholder={placeholder ?? "공고명, 공고번호, 발주기관으로 찾기"}
        value={value}
        variant="popup"
      />
    </form>
  );
}
