import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const virtualModules = {
  "next/image": "export default function Image() { return null; }",
  "next/link": 'import React from "react"; export default function Link(props) { return React.createElement("a", props); }',
  "./company-business-number-correction-step": `
    import React from "react";
    export function CompanyBusinessNumberCorrectionStep({ onConfirm }) {
      return React.createElement("button", {
        onClick: () => onConfirm("CORRECT_CURRENT_UNVERIFIED"),
      }, "번호 확인 계속");
    }
  `,
  "./company-public-profile-confirmation": `
    import React from "react";
    export function CompanyPublicProfileConfirmation({ onConfirm, onEdit }) {
      return React.createElement(React.Fragment, null, React.createElement("button", { onClick: onConfirm }, "공개정보 계속"), React.createElement("button", { onClick: onEdit }, "수기 입력"));
    }
  `,
  "./company-registration-options": `
    import React from "react";
    export function CompanyRegistrationOptions({ onSubmit, onBack }) {
      return React.createElement(React.Fragment, null, React.createElement("button", { onClick: onBack }, "등록 이전"), React.createElement("button", {
        onClick: () => onSubmit({ preferredBidNoticeAmountRange: "ANY", representative: true }),
      }, "등록 선택 완료"));
    }
  `,
  "./company-manual-profile-entry": `
    export function CompanyManualProfileEntry() { return null; }
  `,
  "./company-registration-conflict-choice": `
    import React from "react";
    export function CompanyRegistrationConflictChoiceStep() {
      return React.createElement("p", null, "같은 번호 충돌 선택");
    }
  `,
  "./company-primary-industry-selection": `
    import React from "react";
    export function CompanyPrimaryIndustrySelection({ onConfirm, requireIndustryId }) { return React.createElement(React.Fragment, null, React.createElement("button", { onClick: () => onConfirm({ industryId: 8, code: "4991", name: "지붕판금" }), "data-id-required": requireIndustryId }, "업종 선택 완료"), React.createElement("button", { onClick: () => onConfirm({ industryId: 9, code: "0037", name: "전기공사업" }) }, "다른 업종 선택")); }
  `,
  "./company-manual-performance": `
    import React from "react";
    export function ManualPerformanceEntry({ onConfirm, profile }) { return React.createElement(React.Fragment, null, React.createElement("button", { onClick: () => onConfirm({ amountKrw: "99999999999999999999", assessmentYear: null, representativeLicense: true, primaryIndustryCode: profile.primaryIndustry?.code ?? null, certifications: { WOMEN_OWNED: true, DISABLED_OWNED: false, SOCIAL_ENTERPRISE: null } }) }, "수기 입력 완료"), React.createElement("button", { onClick: () => onConfirm({ amountKrw: "", assessmentYear: null, representativeLicense: null, primaryIndustryCode: null, certifications: { WOMEN_OWNED: true } }) }, "인증만 입력 완료")); }
  `,
};

let dom;
let vite;
let RegistrationFlow;

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/auth/company/register/document",
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    MouseEvent: { configurable: true, value: dom.window.MouseEvent },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });
  vite = await createServer({
    root: PROJECT_ROOT,
    appType: "custom",
    logLevel: "silent",
    resolve: {
      alias: [
        ...Object.keys(virtualModules).map((source) => ({
          find: source,
          replacement: `virtual:mate-flow-test:${source}`,
        })),
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-registration-flow-mocks",
      enforce: "pre",
      resolveId(source) {
        const prefix = "virtual:mate-flow-test:";
        return source.startsWith(prefix) ? `\0mate-flow-test:${source.slice(prefix.length)}` : null;
      },
      load(id) {
        const prefix = "\0mate-flow-test:";
        return id.startsWith(prefix) ? virtualModules[id.slice(prefix.length)] : null;
      },
    }],
  });
  ({ CompanyRegistrationFlow: RegistrationFlow } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/company-registration-flow.tsx",
  ));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

test("번호 조회 확인 화면은 조회된 주력업종을 표시하고 개업일이 없을 때만 하이픈을 표시한다", async () => {
  const root = createRoot(document.getElementById("root"));
  let restarted = false;
  const profile = {
    ...flowProps().profile, representativeName: "김용찬", primaryIndustry: { code: "42", name: "기존 업종" },
    baseAddress: "대전광역시 대덕구", telephoneNumber: "042-475-7731", openingDate: null,
  };
  const props = {
    ...flowProps(), profile, fromBusinessNumber: true, businessNumberCorrection: null, conflict: null,
    onRestart() { restarted = true; },
  };
  try {
    await act(async () => root.render(React.createElement(RegistrationFlow, props)));
    assert.equal(document.querySelector("h2").textContent, "기존 메이트회사가 맞나요?");
    assert.deepEqual([...document.querySelectorAll("dl > div")].map(row => row.textContent), [
      "대표자명김용찬", "사업자등록번호222-22-22222", "주력업종기존 업종", "주소대전광역시 대덕구", "전화번호042-475-7731", "개업일-",
    ]);
    await act(async () => root.render(React.createElement(RegistrationFlow, {
      ...props, profile: { ...profile, primaryIndustry: null },
    })));
    assert.deepEqual([...document.querySelectorAll("dl > div")].map(row => row.textContent), [
      "대표자명김용찬", "사업자등록번호222-22-22222", "주소대전광역시 대덕구", "개업일-", "전화번호042-475-7731",
    ]);
    await click(button("뒤로가기"));
    assert.equal(restarted, true);
    await act(async () => root.render(React.createElement(RegistrationFlow, {
      ...props, profile: { ...profile, openingDate: "2009-02-01" },
    })));
    assert.match(document.body.textContent, /개업일2009\.02/);
    await click(button("다음"));
    assert.match(document.body.textContent, /공개정보 계속/);
  } finally { await act(async () => root.unmount()); }
});

test("서류 등록에서 개업일은 연월로 표시하고 번호 조회에서 회사명이 없으면 진행을 막는다", async () => {
  const root = createRoot(document.getElementById("root"));
  const props = { ...flowProps(), businessNumberCorrection: null, conflict: null };
  const profile = { ...props.profile, businessNumberSource: "USER_INPUT", openingDate: "20090203" };
  try {
    await act(async () => root.render(React.createElement(RegistrationFlow, { ...props, profile })));
    assert.equal(document.querySelector("h2").textContent, profile.companyName + "회사가 맞나요?");
    assert.match(document.body.textContent, /주력업종/);
    assert.match(document.body.textContent, /개업일2009\.02/);
    await act(async () => root.render(React.createElement(RegistrationFlow, {
      ...props, fromBusinessNumber: true, profile: { ...profile, companyName: null },
    })));
    assert.match(document.body.textContent, /회사명을 확인하지 못했어요/);
    assert.equal(button("다음").disabled, true);
  } finally { await act(async () => root.unmount()); }
});

test("number correction precedes registration and never mixes with same-number conflict choice", async () => {
  document.getElementById("root").replaceChildren();
  const submissions = [];
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(RegistrationFlow, {
      ...flowProps(),
      onSubmit(selection) { submissions.push(selection); },
    })));

    assert.match(document.body.textContent, /번호 확인 계속/);
    await click(button("번호 확인 계속"));
    await click(button("다음"));
    await click(button("공개정보 계속"));
    assert.doesNotMatch(document.body.textContent, /같은 번호 충돌 선택/);
    await click(button("등록 선택 완료"));

    assert.deepEqual(submissions, [{
      preferredBidNoticeAmountRange: "ANY",
      representative: true,
      businessNumberCorrectionChoice: "CORRECT_CURRENT_UNVERIFIED",
    }]);
  } finally {
    await act(async () => root.unmount());
  }
});

test("certification-only draft does not require a capability industry ID", async () => {
  for (const required of [false, true]) {
    document.getElementById("root").replaceChildren(); const submissions = []; const root = createRoot(document.getElementById("root"));
    function Harness() {
      const [selected, setSelected] = React.useState(null);
      return React.createElement(RegistrationFlow, { ...flowProps(), businessNumberCorrection: null, conflict: null,
        profile: { ...flowProps().profile, primaryIndustry: null, capability: { amountKrw: null } },
        primaryIndustrySelection: { accessToken: "test", selected, onSelect: setSelected, required }, onSubmit: value => submissions.push(value) });
    }
    try {
      await act(async () => root.render(React.createElement(Harness)));
      await click(button("다음")); await click(button("수기 입력")); await click(button("인증만 입력 완료")); await click(button("공개정보 계속"));
      if (required) { assert.equal(button("업종 선택 완료").getAttribute("data-id-required"), "false"); await click(button("업종 선택 완료")); }
      await click(button("등록 선택 완료"));
      assert.equal(submissions[0].manualPerformance.amountKrw, ""); assert.equal(submissions[0].manualPerformance.certifications.WOMEN_OWNED, true);
    } finally { await act(async () => root.unmount()); }
  }
});

test("manual capability selects the real industry once and sends the same draft on number and document paths", async () => {
  for (const required of [false, true]) {
    document.getElementById("root").replaceChildren();
    const submissions = [];
    const root = createRoot(document.getElementById("root"));
    function Harness() {
      const [selected, setSelected] = React.useState(null);
      return React.createElement(RegistrationFlow, { ...flowProps(), businessNumberCorrection: null, conflict: null,
        profile: { ...flowProps().profile, primaryIndustry: null, capability: { amountKrw: null } },
        primaryIndustrySelection: { accessToken: "test", selected, onSelect: setSelected, required },
        onSubmit: value => submissions.push(value),
      });
    }
    try {
      await act(async () => root.render(React.createElement(Harness)));
      await click(button("다음")); await click(button("수기 입력")); await click(button("수기 입력 완료")); await click(button("공개정보 계속"));
      assert.equal(button("업종 선택 완료").getAttribute("data-id-required"), "true");
      await click(button("업종 선택 완료")); await click(button("등록 선택 완료"));
      assert.deepEqual(submissions[0].manualPerformance, { amountKrw: "99999999999999999999", assessmentYear: null, representativeLicense: true, primaryIndustryCode: "4991", resolvedIndustry: { industryId: 8, code: "4991", name: "지붕판금" }, certifications: { WOMEN_OWNED: true, DISABLED_OWNED: false, SOCIAL_ENTERPRISE: null } });
    } finally { await act(async () => root.unmount()); }
  }
});

test("document primary-industry selection does not replace an existing reported assessment target", async () => {
  document.getElementById("root").replaceChildren(); const submissions = []; const root = createRoot(document.getElementById("root"));
  function Harness() {
    const [selected, setSelected] = React.useState(null);
    return React.createElement(RegistrationFlow, { ...flowProps(), businessNumberCorrection: null, conflict: null,
      profile: { ...flowProps().profile, primaryIndustry: { code: "42", name: "기존 업종" }, capability: { amountKrw: "100" } },
      primaryIndustrySelection: { accessToken: "test", selected, onSelect: setSelected, required: true }, onSubmit: value => submissions.push(value) });
  }
  try {
    await act(async () => root.render(React.createElement(Harness)));
    await click(button("다음")); await click(button("수기 입력")); await click(button("수기 입력 완료")); await click(button("공개정보 계속"));
    await click(button("업종 선택 완료")); await click(button("등록 선택 완료"));
    assert.equal(submissions[0].manualPerformance.primaryIndustryCode, "42");
    assert.equal(submissions[0].manualPerformance.resolvedIndustry, null);
  } finally { await act(async () => root.unmount()); }
});

test("changing the selected industry after going back keeps the new code and ID together", async () => {
  document.getElementById("root").replaceChildren(); const submissions = []; const root = createRoot(document.getElementById("root"));
  function Harness() {
    const [selected, setSelected] = React.useState(null);
    return React.createElement(RegistrationFlow, { ...flowProps(), businessNumberCorrection: null, conflict: null,
      profile: { ...flowProps().profile, primaryIndustry: null, capability: { amountKrw: null } },
      primaryIndustrySelection: { accessToken: "test", selected, onSelect: setSelected, required: true }, onSubmit: value => submissions.push(value) });
  }
  try {
    await act(async () => root.render(React.createElement(Harness)));
    await click(button("다음")); await click(button("수기 입력")); await click(button("수기 입력 완료")); await click(button("공개정보 계속"));
    await click(button("업종 선택 완료")); await click(button("등록 이전")); await click(button("다른 업종 선택")); await click(button("등록 선택 완료"));
    assert.equal(submissions[0].manualPerformance.primaryIndustryCode, "0037");
    assert.deepEqual(submissions[0].manualPerformance.resolvedIndustry, { industryId: 9, code: "0037", name: "전기공사업" });
  } finally { await act(async () => root.unmount()); }
});

function flowProps() {
  return {
    alternativeHref: "/auth/company/register/business-number",
    alternativeLabel: "사업자번호로 조회",
    businessNumberCorrection: {
      currentCompanyId: 7,
      currentCompanyName: "기존 메이트",
      currentBusinessNumber: "1111111111",
      certificateBusinessNumber: "2222222222",
      decisionRequired: true,
      allowedChoices: ["CORRECT_CURRENT_UNVERIFIED"],
    },
    conflict: {
      existingCompanyId: 9,
      existingCompanyName: "같은 번호 회사",
      decisionRequired: true,
      allowedChoices: ["REUSE_EXISTING"],
    },
    description: "확인",
    onRestart() {},
    profile: {
      businessNumber: "2222222222",
      companyName: "기존 메이트",
    },
    restartLabel: "재업로드",
    submitting: false,
  };
}

function button(label) {
  const found = [...document.querySelectorAll("button")]
    .find((element) => element.textContent.trim() === label);
  assert.ok(found, `button not found: ${label}`);
  return found;
}

async function click(element) {
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  });
}

test("서류함에서 회사 확인의 뒤로가기와 재업로드를 구분하며 다음 단계 전에는 등록하지 않는다", async () => {
  const root = createRoot(document.getElementById("root"));
  const calls = [];
  try {
    await act(async () => root.render(React.createElement(RegistrationFlow, {
      ...flowProps(), businessNumberCorrection: null, conflict: null,
      onDocumentBoxBack: () => calls.push("back"), onRestart: () => calls.push("upload"),
      onSubmit: () => calls.push("submit"),
    })));
    await click(button("뒤로가기"));
    await click(button("다시 업로드하기"));
    await click(button("다음"));
    assert.ok(button("공개정보 계속"));
    assert.deepEqual(calls, ["back", "upload"]);
  } finally { await act(async () => root.unmount()); }
});
