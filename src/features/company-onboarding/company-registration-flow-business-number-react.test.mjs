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
  "./company-business-number-correction-step": `
    import React from "react";
    export function CompanyBusinessNumberCorrectionStep({ onConfirm }) {
      return React.createElement("button", {
        onClick: () => onConfirm("CORRECT_CURRENT_UNVERIFIED"),
      }, "번호 확인 계속");
    }
  `,
  "./company-information-confirmation": `
    import React from "react";
    export function CompanyInformationConfirmation({ onConfirm }) {
      return React.createElement("button", { onClick: onConfirm }, "기본정보 계속");
    }
  `,
  "./company-public-profile-confirmation": `
    import React from "react";
    export function CompanyPublicProfileConfirmation({ onConfirm }) {
      return React.createElement("button", { onClick: onConfirm }, "공개정보 계속");
    }
  `,
  "./company-registration-options": `
    import React from "react";
    export function CompanyRegistrationOptions({ onSubmit }) {
      return React.createElement("button", {
        onClick: () => onSubmit({ preferredBidNoticeAmountRange: "ANY", representative: true }),
      }, "등록 선택 완료");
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
    export function CompanyPrimaryIndustrySelection() { return null; }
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
    await click(button("기본정보 계속"));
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
