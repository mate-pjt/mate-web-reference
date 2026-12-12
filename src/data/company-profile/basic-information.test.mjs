import assert from "node:assert/strict";
import test from "node:test";

import {
  addIndustry,
  basicInformationChanged,
  basicInformationDraft,
  basicInformationRequest,
  daysInMonth,
  openingDateLabel,
  removeIndustry,
} from "./basic-information.ts";

const roof = { code: "4991", name: "금속창호공사업" };
const earth = { code: "1440", name: "토공사업" };
const profile = {
  companyId: 77, companyName: "합성 회사", businessNumber: "1234567890", representativeName: "대표", verificationStatus: "LEGACY",
  address: { zipCode: "34000", baseAddress: "대전광역시 대덕구 테스트로 1", detailAddress: null },
  telephoneNumber: null, establishedYear: 2009, openingDate: "2009-02-01",
  primaryIndustry: earth, primaryIndustries: [roof, earth], updatedAt: "2026-12-04T00:00:00Z",
};

test("서버 값으로 편집 상태를 만들고 대표 업종은 primaryIndustry를 따른다", () => {
  const draft = basicInformationDraft(profile);
  assert.deepEqual(draft.industries, [roof, earth]);
  assert.equal(draft.primaryIndustryCode, "1440");
  assert.deepEqual([draft.openingYear, draft.openingMonth, draft.openingDay], ["2009", "2", "1"]);
  assert.equal(draft.detailAddress, "");
});

test("바뀐 것이 없으면 저장하지 않고, 하나라도 바뀌면 저장한다", () => {
  const draft = basicInformationDraft(profile);
  assert.equal(basicInformationChanged(profile, draft), false);
  assert.equal(basicInformationChanged(profile, { ...draft, primaryIndustryCode: "4991" }), true);
  assert.equal(basicInformationChanged(profile, { ...draft, openingDay: "2" }), true);
});

test("요청은 계약대로 모든 key를 담고 주소 빈 값은 null, 날짜는 두 자리로 맞춘다", () => {
  const result = basicInformationRequest({ ...basicInformationDraft(profile), zipCode: " ", detailAddress: " 2층 " });
  assert.deepEqual(result, {
    ok: true,
    request: {
      industryCodes: ["4991", "1440"],
      primaryIndustryCode: "1440",
      address: { zipCode: null, baseAddress: "대전광역시 대덕구 테스트로 1", detailAddress: "2층" },
      openingDate: "2009-02-01",
    },
  });
});

test("주소와 개업일을 모두 비우면 null로 보낸다", () => {
  const draft = { ...basicInformationDraft(profile), zipCode: "", baseAddress: "", detailAddress: "", openingYear: "", openingMonth: "", openingDay: "" };
  const result = basicInformationRequest(draft);
  assert.equal(result.ok, true);
  assert.equal(result.request.address, null);
  assert.equal(result.request.openingDate, null);
});

test("화면에서 알 수 있는 입력 오류는 보내기 전에 알려 준다", () => {
  const draft = basicInformationDraft(profile);
  assert.deepEqual(basicInformationRequest({ ...draft, industries: [], primaryIndustryCode: "" }), { ok: false, message: "주력업종을 1개 이상 선택해 주세요." });
  assert.deepEqual(basicInformationRequest({ ...draft, primaryIndustryCode: "9999" }), { ok: false, message: "대표 업종을 선택해 주세요." });
  assert.deepEqual(basicInformationRequest({ ...draft, baseAddress: "" }), { ok: false, message: "기본 주소를 입력해 주세요." });
  assert.deepEqual(basicInformationRequest({ ...draft, openingDay: "" }), { ok: false, message: "개업일은 연·월·일을 모두 고르거나 모두 비워 주세요." });
  assert.deepEqual(basicInformationRequest({ ...draft, openingYear: "2023", openingMonth: "2", openingDay: "29" }), { ok: false, message: "없는 날짜예요. 개업일을 다시 골라 주세요." });
});

test("업종 추가는 중복을 막고, 대표 업종을 빼면 남은 첫 업종이 대표가 된다", () => {
  const draft = basicInformationDraft(profile);
  assert.equal(addIndustry(draft, roof), draft);
  const added = addIndustry(draft, { code: "2110", name: "실내건축공사업" });
  assert.deepEqual(added.industries.map(i => i.code), ["4991", "1440", "2110"]);
  const removed = removeIndustry(added, "1440");
  assert.deepEqual(removed.industries.map(i => i.code), ["4991", "2110"]);
  assert.equal(removed.primaryIndustryCode, "4991");
  assert.equal(addIndustry({ ...draft, industries: [], primaryIndustryCode: "" }, roof).primaryIndustryCode, "4991");
});

test("월별 마지막 날짜와 개업일 문구", () => {
  assert.equal(daysInMonth("2024", "2"), 29);
  assert.equal(daysInMonth("2023", "2"), 28);
  assert.equal(daysInMonth("", ""), 31);
  assert.equal(openingDateLabel("2009-02-03"), "2009.02");
  assert.equal(openingDateLabel("20090203"), "2009.02");
  assert.equal(openingDateLabel("20241231"), "2024.12");
  assert.equal(openingDateLabel("2009.02"), "2009.02");
  for (const missing of [null, undefined, "", " ", "2009", "20091300", "2023-02-29"]) {
    assert.equal(openingDateLabel(missing), "-");
  }
});

test("개업일을 연월로 표시해도 회사 정보의 편집값과 저장 요청에는 일자가 남는다", () => {
  const company = { ...profile, openingDate: "2009-02-03" };
  assert.equal(openingDateLabel(company.openingDate), "2009.02");
  const draft = basicInformationDraft(company);
  assert.equal(draft.openingDay, "3");
  const saved = basicInformationRequest({ ...draft, detailAddress: "2층" });
  assert.equal(saved.request.openingDate, "2009-02-03");
});

test("인증 회사는 개업일을 비울 수 없고, 인증 전 회사는 개업일을 보내지 않는다", () => {
  const verified = { ...basicInformationDraft({ ...profile, verificationStatus: "VERIFIED" }), openingYear: "", openingMonth: "", openingDay: "" };
  assert.deepEqual(basicInformationRequest(verified), { ok: false, message: "인증된 회사는 개업일을 비울 수 없어요. 연·월·일을 모두 골라 주세요." });
  const unverified = basicInformationRequest(basicInformationDraft({ ...profile, verificationStatus: "UNVERIFIED", openingDate: null }));
  assert.equal(unverified.ok, true);
  assert.equal(unverified.request.openingDate, null);
});
