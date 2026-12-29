import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test, { before, after } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

let dom, vite, CorrectionRounds, correctionRoundLabel, correctionBadgeLabel;
const rootPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const mocks = {
  "@/lib/fixture-aware-router": 'export function useRouter(){return {push(href){globalThis.__roundTest.pushed.push(href);},replace(){},refresh(){},back(){}};}',
  "@/components/ui/figma-image": 'import React from "react"; export default function Image({src,alt}) { return React.createElement("img", {src,alt}); }',
  "@/components/icons": 'export function RightArrowIcon(){return null;}',
  "@/components/ui/reference-dialog": 'import React from "react"; export function ReferenceDialog({children,title,footer}){return React.createElement("section",{role:"dialog"},title,children,footer);}',
  "@/data/bids/detail-reader": 'export function loadBidNoticeCorrectionRounds(...args){return globalThis.__roundTest.load(...args);}',
};
const sectionsMocks = ["./bid-detail-money", "./bid-collection-status", "./bid-result-panel", "@/components/ui/file-download-link", "@/components/ui/file-preview", "./bid-office-preview", "@/components/ui/pagination", "@/components/ui/fixture-link"];
for (const name of sectionsMocks) mocks[name] = "export default function Stub(){return null;} export const BidMoneyAmount=Stub, BidCollectionStatus=Stub, collectionStatusText=()=>null, BidResultPanel=Stub, FileDownloadLink=Stub, FilePreview=Stub, BidOfficePreview=Stub, Pagination=Stub;";
mocks["@/components/icons"] += " export function LimitIcon(){return null;} export function ClipIcon(){return null;} export function CompanyIcon(){return null;} export function DownArrowIcon(){return null;}";

before(async () => {
  dom = new JSDOM("<html><body></body></html>", { url: "http://localhost/bids/12" });
  Object.defineProperties(globalThis, { window: { configurable: true, value: dom.window }, document: { configurable: true, value: dom.window.document }, HTMLElement: { configurable: true, value: dom.window.HTMLElement }, MouseEvent: { configurable: true, value: dom.window.MouseEvent }, IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true } });
  const virtual = id => "virtual:round-test:" + id;
  vite = await createServer({ root: rootPath, appType: "custom", logLevel: "silent", resolve: { alias: [...Object.keys(mocks).map(find => ({ find, replacement: virtual(find) })), { find: "@", replacement: path.join(rootPath, "src") }] }, server: { middlewareMode: true }, plugins: [{ name: "round-tests", enforce: "pre", resolveId(id) { if (id.startsWith("virtual:round-test:")) return "\0" + id; }, load(id) { if (id.startsWith("\0virtual:round-test:")) return mocks[id.slice("\0virtual:round-test:".length)]; } }] });
  ({ BidDetailCorrectionRounds: CorrectionRounds, correctionRoundLabel } = await vite.ssrLoadModule("/src/components/bids/bid-detail-correction-rounds.tsx"));
  ({ correctionBadgeLabel } = await vite.ssrLoadModule("/src/components/bids/bid-detail-presentation.ts"));
});
after(async () => { await vite?.close(); dom?.window.close(); delete globalThis.__roundTest; });

const round = (bidNoticeId, bidNtceOrd, current, changedAt = null) => ({ bidNoticeId, bidNtceNo: "R26BK00000285", bidNtceOrd, noticeChangedAt: changedAt, changeReason: null, noticePublishedAt: "2026-08-10T09:00:00+09:00", current });
async function mount(props) { const host = document.createElement("div"); document.body.replaceChildren(host); const root = createRoot(host); await act(async () => { root.render(React.createElement(CorrectionRounds, props)); }); return root; }
async function settle(fn = () => {}) { await act(async () => { await fn(); await Promise.resolve(); }); }
const button = text => { const found = [...document.querySelectorAll("button")].find(b => b.textContent === text); assert.ok(found, `button ${text}`); return found; };
const click = element => settle(() => element.dispatchEvent(new MouseEvent("click", { bubbles: true })));

test("labels keep the leading-zero source order and treat 000 as the first notice", () => {
  assert.equal(correctionRoundLabel("000"), "최초 입찰공고");
  assert.equal(correctionRoundLabel("002"), "2차 정정 입찰공고");
  assert.equal(correctionBadgeLabel("003"), "3차 정정");
  assert.equal(correctionBadgeLabel("000"), "정정");
  assert.equal(correctionBadgeLabel("A1"), "정정");
  assert.equal(correctionRoundLabel("A1"), "A1차 입찰공고");
});

test("the server-rendered detail view only takes components from client files", () => {
  // 서버 화면이 "use client" 파일의 일반 함수를 부르면 운영에서 페이지 전체가 500이 된다.
  const directory = path.join(rootPath, "src/components/bids");
  const view = readFileSync(path.join(directory, "bid-detail-view.tsx"), "utf8");
  assert.doesNotMatch(view, /^["']use client["']/);
  for (const [, names, file] of view.matchAll(/^import \{([^}]*)\} from ["']((?:\.|@)\/[^"']+)["'];/gm)) {
    const base = file.startsWith("@/") ? path.join(rootPath, "src", file.slice(2)) : path.join(directory, file);
    const found = [".tsx", ".ts", "/index.tsx", "/index.ts"].map(ext => base + ext).find(name => existsSync(name));
    assert.ok(found, `${file} 파일을 찾지 못했다`);
    if (!/^["']use client["']/.test(readFileSync(found, "utf8"))) continue;
    for (const name of names.split(",").map(item => item.trim()).filter(Boolean)) {
      assert.match(name, /^(type )?[A-Z]/, `${name}은 컴포넌트가 아니므로 "use client"가 없는 파일로 옮긴다`);
    }
  }
});

test("several public rounds show the count and open another round's detail from the dialog", async () => {
  globalThis.__roundTest = { pushed: [], load: async id => { assert.equal(id, 12); return { items: [round(12, "002", true, "2026-08-12T10:00:00+09:00"), round(11, "001", false, "2026-08-11T14:30:00+09:00"), round(10, "000", false)] }; } };
  const root = await mount({ bidNoticeId: 12, returnTo: "/bids?view=ALL" });
  try {
    assert.match(document.body.textContent, /이 입찰공고, 2번이나 바뀌었어요!/);
    await click(button("이전 입찰공고 확인하기"));
    const rows = [...document.querySelectorAll('[role="dialog"] label')].map(label => label.textContent);
    assert.deepEqual(rows, ["2차 정정 입찰공고2026.08.12", "1차 정정 입찰공고2026.08.11", "최초 입찰공고2026.08.10"]);
    assert.equal(button("입찰공고 확인하기").disabled, true);
    const radios = () => document.querySelectorAll('input[type="radio"]');
    assert.equal(radios()[0].checked, true);
    await settle(() => radios()[1].click());
    assert.equal(button("입찰공고 확인하기").disabled, false);
    await click(button("닫기"));
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.deepEqual(globalThis.__roundTest.pushed, []);
    await click(button("이전 입찰공고 확인하기"));
    assert.equal(radios()[0].checked, true);
    assert.equal(button("입찰공고 확인하기").disabled, true);
    await settle(() => radios()[2].click());
    await click(button("입찰공고 확인하기"));
    assert.deepEqual(globalThis.__roundTest.pushed, ["/bids/10?returnTo=%2Fbids%3Fview%3DALL"]);
  } finally { await settle(() => root.unmount()); }
});

test("이전 차수의 변경일과 최신 입찰공고 복귀 경로를 표시한다", async () => {
  const items = [round(9, "003", false), round(12, "002", true, "2026-05-21T16:30:00Z"), round(10, "000", false)];
  globalThis.__roundTest = { pushed: [], load: async () => ({ items }) };
  const root = await mount({ bidNoticeId: 12, returnTo: "/bids?view=ALL&page=3" });
  try {
    assert.ok(document.body.textContent.includes("현재 2차 정정 입찰공고(2026.05.22 변경) 내용을 보고 있어요."));
    await click(button("최근 입찰공고 보기"));
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.deepEqual(globalThis.__roundTest.pushed, ["/bids/9?returnTo=%2Fbids%3Fview%3DALL%26page%3D3"]);
  } finally { await settle(() => root.unmount()); }
});

test("최초 공고는 게시일을 표시하고 정정일이 없을 때는 게시일을 변경일로 쓰지 않는다", async () => {
  for (const [current, notice] of [
    [round(10, "000", true), "현재 최초 입찰공고(2026.08.10 게시) 내용을 보고 있어요."],
    [round(11, "001", true), "현재 1차 정정 입찰공고 내용을 보고 있어요."],
  ]) {
    globalThis.__roundTest = { pushed: [], load: async () => ({ items: [round(12, "002", false), current] }) };
    const root = await mount({ bidNoticeId: current.bidNoticeId, returnTo: "/bids" });
    try {
      assert.ok(document.body.textContent.includes(notice));
      await click(button("최근 입찰공고 보기"));
      assert.deepEqual(globalThis.__roundTest.pushed, ["/bids/12?returnTo=%2Fbids"]);
    } finally { await settle(() => root.unmount()); }
  }
});

test("a single round renders nothing and a failure offers retry", async () => {
  globalThis.__roundTest = { pushed: [], load: async () => ({ items: [round(12, "000", true)] }) };
  let root = await mount({ bidNoticeId: 12, returnTo: "/bids" });
  assert.equal(document.body.textContent, "");
  await settle(() => root.unmount());

  let failing = true;
  globalThis.__roundTest = { pushed: [], load: async () => { if (failing) throw new Error("offline"); return { items: [round(12, "001", true), round(10, "000", false)] }; } };
  root = await mount({ bidNoticeId: 12, returnTo: "/bids" });
  try {
    assert.match(document.body.textContent, /정정 이력을 불러오지 못했어요/);
    failing = false;
    await click(button("다시 시도"));
    assert.match(document.body.textContent, /1번이나 바뀌었어요/);
  } finally { await settle(() => root.unmount()); }
});
