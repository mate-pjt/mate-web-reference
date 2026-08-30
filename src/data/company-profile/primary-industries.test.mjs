import assert from "node:assert/strict";
import test from "node:test";

import { companyPrimaryIndustries } from "./primary-industries.ts";

test("복수 주력업종이 있으면 같은 순서로 모두 사용한다", () => {
  const industries = [
    { code: "1440", name: "토공사업" },
    { code: "4991", name: "금속창호공사업" },
  ];

  assert.deepEqual(
    companyPrimaryIndustries({ primaryIndustries: industries, primaryIndustry: industries[0] }),
    industries,
  );
});

test("복수 필드가 없는 구응답은 단일 주 업종을 목록으로 사용한다", () => {
  const primaryIndustry = { code: "4991", name: "금속창호공사업" };

  assert.deepEqual(companyPrimaryIndustries({ primaryIndustry }), [primaryIndustry]);
});

test("복수와 단일 업종이 모두 없으면 빈 목록을 사용한다", () => {
  assert.deepEqual(companyPrimaryIndustries({ primaryIndustry: null }), []);
});
