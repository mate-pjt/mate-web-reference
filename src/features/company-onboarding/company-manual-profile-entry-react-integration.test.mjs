import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

let dom;
let vite;
let ManualProfileEntry;

const virtualModules = {
  "@/components/ui/button": `
    import React from "react";
    export function Button({ children, onClick, type = "button", ...props }) {
      return React.createElement("button", { onClick, type, ...props }, children);
    }
    export function ButtonLink({ children, href, ...props }) {
      return React.createElement("a", { href, ...props }, children);
    }
  `,
  "@/components/ui/input": `
    import React from "react";
    export function TextInput({ onValueChange, value, ...props }) {
      return React.createElement("input", {
        ...props,
        value,
        onInput: (event) => onValueChange?.(event.currentTarget.value),
      });
    }
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/auth/company/register/document",
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    HTMLInputElement: { configurable: true, value: dom.window.HTMLInputElement },
    Event: { configurable: true, value: dom.window.Event },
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
          replacement: `virtual:mate-test:${source}`,
        })),
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-manual-profile-entry-mocks",
      enforce: "pre",
      resolveId(source) {
        const prefix = "virtual:mate-test:";
        return source.startsWith(prefix) ? `\0mate-test:${source.slice(prefix.length)}` : null;
      },
      load(id) {
        const prefix = "\0mate-test:";
        return id.startsWith(prefix) ? virtualModules[id.slice(prefix.length)] : null;
      },
    }],
  });

  ({ CompanyManualProfileEntry: ManualProfileEntry } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/company-manual-profile-entry.tsx",
  ));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

test("Nara-unregistered verified company can continue with a manually entered profile", async () => {
  document.getElementById("root").replaceChildren();
  const submissions = [];
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(
      React.createElement(ManualProfileEntry, {
        onConfirm(profile) { submissions.push(profile); },
        onRestart() {},
        profile: companyProfile(),
      }),
    )));

    assert.match(document.body.textContent, /나라장터에서 회사 정보를 찾지 못했어요/);
    assert.match(document.body.textContent, /305-81-78663/);
    assert.match(document.body.textContent, /김요한/);
    assert.match(document.body.textContent, /개업일2009\.02/);

    await click(button("다음"));
    assert.match(document.body.textContent, /회사명을 입력해 주세요/);
    assert.equal(submissions.length, 0);

    const inputs = [...document.querySelectorAll("input")];
    await setInput(inputs[0], "  주식회사 메이트  ");
    await setInput(inputs[1], "  서울특별시 강남구  ");
    await setInput(inputs[2], "  101호  ");
    await setInput(inputs[3], "  02-1234-5678  ");
    await click(button("다음"));

    assert.deepEqual(submissions, [{
      companyName: "주식회사 메이트",
      baseAddress: "서울특별시 강남구",
      detailAddress: "101호",
      telephoneNumber: "02-1234-5678",
    }]);
  } finally {
    await act(async () => root.unmount());
  }
});

function companyProfile() {
  return {
    businessNumber: "3058178663",
    businessNumberSource: "BUSINESS_REGISTRATION_CERTIFICATE",
    companyName: null,
    representativeName: "김요한",
    representativeNameSource: "BUSINESS_REGISTRATION_CERTIFICATE",
    openingDate: "20090203",
    openingDateSource: "BUSINESS_REGISTRATION_CERTIFICATE",
    baseAddress: null,
    detailAddress: null,
    telephoneNumber: null,
    companyInformationSource: null,
    companyInformationCheckedAt: null,
    primaryIndustry: null,
    primaryIndustrySource: null,
    capability: {
      amountKrw: null,
      assessmentYear: null,
      representativeLicenseStatus: "UNKNOWN",
      source: null,
      sourceSnapshotDate: null,
    },
    certifications: {
      WOMEN_OWNED: { status: "UNKNOWN", source: null, sourceSnapshotDate: null },
      DISABLED_OWNED: { status: "UNKNOWN", source: null, sourceSnapshotDate: null },
      SOCIAL_ENTERPRISE: { status: "UNKNOWN", source: null, sourceSnapshotDate: null },
    },
  };
}

function button(label) {
  const found = [...document.querySelectorAll("button")].find((element) => element.textContent.trim() === label);
  assert.ok(found, `button not found: ${label}`);
  return found;
}

async function click(element) {
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  });
}

async function setInput(input, value) {
  assert.ok(input);
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(input, value);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}
