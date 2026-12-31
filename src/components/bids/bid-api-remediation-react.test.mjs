import assert from "node:assert/strict";
import path from "node:path";
import test, { before, after } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

let dom, vite, Board, Sidebar, ResultPanel, OfficePreview, DetailSections, DetailResults, ResultCard, DetailItems, MoneyMode;
const rootPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const mocks = {
  "server-only": "export {};",
  "@/lib/fixture-aware-router": 'export function useRouter(){return {push(){},replace(){},refresh(){},back(){}};}',
  "next/image": 'import React from "react"; export default function Image({src,alt}) { return React.createElement("img", {src,alt}); }',
  "@/components/ui/figma-image": 'import React from "react"; export default function Image({src,alt}) { return React.createElement("img", {src,alt}); }',
  "next/link": 'import React from "react"; export default function Link({children,...p}) { return React.createElement("a",p,children); }',
  "@/components/icons": 'import React from "react"; export function CheckIcon(){return null;} export function RightArrowIcon() { return null; } export function LimitIcon(){return null;} export function ClipIcon(){return null;} export function ShareIcon(){return null;} export function ShortcutIcon(){return null;} export function CompanyIcon(){return null;} export function DownArrowIcon(){return null;} export function CloseIcon(){return null;} export function InfoIcon(){return null;}',
  "@/components/ui/figma-page": 'import React from "react"; export function FigmaPageHeading(){return null;} export function PageTopButton(){return null;} export function FigmaToast({children}){return React.createElement("p",null,children);}',
  "@/components/ui/file-preview": 'export function FilePreview(){return null;}',
  "@/components/ui/pagination": 'export function Pagination(){return null;}',
  "@/components/my-page-shell": 'import React from "react"; export function MyPageShell({children}){return React.createElement("main",null,children);}',
  "@/components/ui/reference-controls": 'import React from "react"; export function ActionButton({children,tone,...p}){return React.createElement("button",p,children);}',
  "@/components/ui/reference-dialog": 'import React from "react"; export function ReferenceDialog({children,title,footer}){return React.createElement("section",{role:"dialog",tabIndex:-1},title,children,footer);}',
  "@/features/auth/session/auth-session-provider": 'export function useAuthSession(){return globalThis.__bidTest.session;}',
  "@/data/bid-alerts/client": 'export function getBidAlerts(...args){return globalThis.__bidTest.list(...args);} export function getBidAlertStatus(...args){return globalThis.__bidTest.status(...args);} export function setBidAlert(...args){return globalThis.__bidTest.write(...args);}',
  "@/data/bids/detail-reader": 'export async function loadBidNoticeCorrectionRounds(){return {items:[]};} export function loadPublicBidDetail(...args){return globalThis.__bidTest.detail(...args);} export function loadBidAttachments(...args){return globalThis.__bidTest.attachmentsLoad ? globalThis.__bidTest.attachmentsLoad(...args) : Promise.resolve({attachments:[]});} export function loadBidBaseAmounts(...args){return globalThis.__bidTest.baseLoad ? globalThis.__bidTest.baseLoad(...args) : Promise.resolve(globalThis.__bidTest.base);} export function loadBidResults(){return Promise.resolve(globalThis.__bidTest.results);} export function loadRelatedBidNotices(){return Promise.resolve(globalThis.__bidTest.related);} export function loadBidPurchaseItems(){return globalThis.__bidTest.purchaseLoad ? globalThis.__bidTest.purchaseLoad() : Promise.resolve(globalThis.__bidTest.purchase);} export function loadBidConstructionCapabilityLimits(){return globalThis.__bidTest.capability();} export function bidAttachmentContentUrl(bid,id,disposition){return `/content/${bid}/${id}?disposition=${disposition}`;}',
  "@/data/bids/api-client": 'export function fetchBidApiData(...args){return globalThis.__bidTest.participants(...args);}',
  "@/features/bid-analysis/bid-price-section": 'import React from "react"; export function BidPriceSection(){return React.createElement("div",{"data-testid":"bid-price-section"});}',
  "@/data/company-team/client": 'export async function getCurrentCompanyPermissions(token,companyId){return {companyId,membershipId:1,permissionCodes:["COMPANY_INFORMATION_VIEW","COMPANY_INFORMATION_CHANGE_REVIEW"]};}',
  "@/data/company-profile/client": 'export function getCompanyProfileChangeProposals(...args){return globalThis.__bidTest.proposals(...args);}',
};
before(async () => {
  dom = new JSDOM("<html><body></body></html>", { url: "http://localhost/bids" });
  Object.defineProperties(globalThis, { window: { configurable: true, value: dom.window }, document: { configurable: true, value: dom.window.document }, HTMLElement: { configurable: true, value: dom.window.HTMLElement }, MouseEvent: { configurable: true, value: dom.window.MouseEvent }, IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true } });
  vite = await createServer({ root: rootPath, appType: "custom", logLevel: "silent", resolve: { alias: [...Object.keys(mocks).map(find => ({ find, replacement: "virtual:bid-test:" + find })), { find: "@", replacement: path.join(rootPath, "src") }] }, server: { middlewareMode: true }, plugins: [{ name: "bid-remediation-tests", enforce: "pre", resolveId(id){if(id.startsWith("virtual:bid-test:"))return "\0"+id;}, load(id){if(id.startsWith("\0virtual:bid-test:"))return mocks[id.slice("\0virtual:bid-test:".length)];} }] });
  Board = (await vite.ssrLoadModule("/src/features/bid-alerts/bid-alert-board.tsx")).BidAlertBoard;
  Sidebar = (await vite.ssrLoadModule("/src/components/bids/bid-alert-sidebar.tsx")).BidAlertSidebar;
  ResultPanel = (await vite.ssrLoadModule("/src/components/bids/bid-result-panel.tsx")).BidResultPanel;
  const { BidBaseAmountsProvider, BidDetailSections } = await vite.ssrLoadModule("/src/components/bids/bid-detail-sections.tsx");
  // 상세 화면처럼 기초금액 조회를 감싼 상태로 띄운다.
  DetailSections = function DetailSectionsWithBaseAmounts(props) { return React.createElement(BidBaseAmountsProvider, props, React.createElement(BidDetailSections, props)); };
  ({ BidDetailResults: DetailResults, ResultCard } = await vite.ssrLoadModule("/src/components/bids/bid-detail-sections.tsx"));
  DetailItems = (await vite.ssrLoadModule("/src/components/bids/bid-detail-sections.tsx")).BidDetailItemSection;
  MoneyMode = (await vite.ssrLoadModule("/src/components/bids/bid-detail-money.tsx")).BidDetailMoneyMode;
  OfficePreview = (await vite.ssrLoadModule("/src/components/bids/bid-office-preview.tsx")).BidOfficePreview;
});
after(async () => { await vite?.close(); dom?.window.close(); delete globalThis.__bidTest; });
const deferred = () => { let resolve; let reject; const promise = new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject}; };
const session = id => ({ status: "authenticated", authentication: { account: { id }, accessToken: "token-"+id }, refreshAuthentication: async()=>{} });
const alert = (id,name="공고"+id) => ({bidNoticeId:id,bidNtceNo:"R",bidNtceOrd:"001",noticeName:name,category:"GENERAL",registeredAt:"2026-10-19T01:00:00Z",bidCloseAt:null,openAt:null});
const page = (category,content) => ({ category,content,page:0,totalPages:1,counts:{total:content.length,general:content.length,corrected:0,closed:0,resultCompleted:0} });
function fixture(){ return { session:session(1),list:async(token,category)=>page(category,category==="GENERAL"?[alert(1,"A 전용 공고")]:[]),status:async()=>({active:false}),write:async()=>({active:true}),detail:async()=>({header:{bidType:"GOODS"},agencies:{demandAgency:{name:"기관"},noticeAgency:{name:"공고기관"}},procedure:{contractMethod:"LIMITED"},amount:{estimatedPrice:10000}}),participants:async()=>({participants:[],totalElements:0,hasNext:false}) }; }
async function mount(Component,props={}) { const host=document.createElement("div");document.body.replaceChildren(host);const root=createRoot(host);await act(async()=>{root.render(React.createElement(Component,props));});return root; }
async function settle(fn=()=>{}){await act(async()=>{await fn();await Promise.resolve();});}
function button(text){const result=[...document.querySelectorAll("button")].find(b=>b.textContent===text);assert.ok(result,`button ${text}`);return result;}
async function click(element){await settle(()=>element.dispatchEvent(new MouseEvent("click",{bubbles:true})));}

test("attachment retry restores real file actions and changing notices clears the previous preview", async()=>{
  const h=globalThis.__bidTest=fixture();let failing=true;
  h.base={sectionCollectionState:{status:"SUCCEEDED",freshness:"CURRENT"},items:[]};h.related={items:[]};
  h.attachmentsLoad=async bid=>{
    if(failing)throw Error("offline");
    return {bidNoticeId:bid,attachments:[{attachmentId:bid*10+1,fileOrder:1,fileName:`공고-${bid}.pdf`,previewType:"PDF"}]};
  };
  const props=bidNoticeId=>({bidNoticeId,noticeStatus:"NORMAL",returnTo:"/bids"});
  const root=await mount(DetailSections,props(1));
  try{
    assert.match(document.body.textContent,/정보를 불러오지 못했어요/);assert.equal(document.querySelector('a[download]'),null);
    assert.doesNotMatch(document.body.textContent,/기초금액 세부정보/);
    failing=false;await click(button("다시 시도"));
    assert.equal(document.querySelector('a[download]').getAttribute('download'),"공고-1.pdf");
    assert.equal(document.querySelector('a[download]').getAttribute('href'),"/content/1/11?disposition=attachment");
    await click(button("미리보기"));assert.ok(document.querySelector('[role="dialog"]'));
    assert.equal(document.querySelector('[role="dialog"] a[download]').getAttribute('download'),"공고-1.pdf");
    await settle(()=>root.render(React.createElement(DetailSections,props(2))));
    assert.equal(Boolean(document.querySelector('[role="dialog"]')),false);
    assert.doesNotMatch(document.body.textContent,/공고-1.pdf/);
    assert.equal(document.querySelector('a[download]').getAttribute('href'),"/content/2/21?disposition=attachment");
  }finally{await settle(()=>root.unmount());}
});

test("account change clears private alert cards immediately and ignores the late previous-account response", async()=>{
  const h=globalThis.__bidTest=fixture(), old=deferred(), fresh=deferred();
  let root=await mount(Board);
  assert.match(document.body.textContent,/A 전용 공고/);assert.match(document.body.textContent,/물품/);assert.doesNotMatch(document.body.textContent,/공사/);
  h.list=(token,category)=> category!=="GENERAL"?Promise.resolve(page(category,[])) : token.startsWith("token-1")?old.promise:fresh.promise;
  h.session={...h.session,authentication:{...h.session.authentication,accessToken:"token-1-refreshed"}};
  await settle(()=>root.render(React.createElement(Board)));
  h.session=session(2);await settle(()=>root.render(React.createElement(Board)));
  assert.doesNotMatch(document.body.textContent,/A 전용 공고/);
  await settle(()=>old.resolve(page("GENERAL",[alert(99,"늦은 A 응답")])));
  assert.doesNotMatch(document.body.textContent,/늦은 A 응답/);
  await settle(()=>fresh.resolve(page("GENERAL",[alert(2,"B 공고")])));
  assert.match(document.body.textContent,/B 공고/);
  await settle(()=>root.unmount());
});
test("sidebar resets account state and ignores a late mutation from the old account", async()=>{
  const h=globalThis.__bidTest=fixture(), pending=deferred(), newStatus=deferred();
  h.status=async()=>({active:true});h.write=()=>pending.promise;
  const root=await mount(Sidebar,{bidNoticeId:5,closeAt:null});
  await click(button("알림 받는 중"));await click(document.querySelector('[role="switch"]'));await click(button("알림 설정하기"));
  h.session=session(2);h.status=()=>newStatus.promise;await settle(()=>root.render(React.createElement(Sidebar,{bidNoticeId:5,closeAt:null})));
  assert.equal(button("입찰공고 알림 받기").disabled,true);
  await settle(()=>pending.resolve({active:true}));assert.equal(button("입찰공고 알림 받기").disabled,true);
  await settle(()=>newStatus.resolve({active:false}));assert.equal(button("입찰공고 알림 받기").disabled,false);
  await settle(()=>root.unmount());
});
test("같은 계정에서 로그인이 갱신돼도 알림 설정 초안과 저장이 유지된다", async t=>{
  const h=globalThis.__bidTest=fixture(), calls=[];
  h.write=async(token,id,active)=>{calls.push({token,id,active});return {active};};
  const props={bidNoticeId:7,closeAt:null};
  const root=await mount(Sidebar,props);
  t.after(()=>settle(()=>root.unmount()));
  await click(button("입찰공고 알림 받기"));
  await click(document.querySelector('[role="switch"]'));
  h.session.authentication.accessToken="refreshed";
  await settle(()=>root.render(React.createElement(Sidebar,props)));
  assert.equal(document.querySelector('[role="switch"]')?.getAttribute("aria-checked"),"true");
  await click(button("알림 설정하기"));
  assert.deepEqual(calls,[{token:"refreshed",id:7,active:true}]);
  assert.ok(button("알림 받는 중"));
});

for(const active of [false,true]){
  test(`공고 알림 ${active?"해제":"설정"} 도중 같은 계정의 로그인 갱신이 저장을 중단하지 않는다`, async t=>{
    const h=globalThis.__bidTest=fixture(),pending=deferred();
    h.status=async()=>({active});
    let signal;
    h.write=(_token,_id,_active,abortSignal)=>{signal=abortSignal;return pending.promise;};
    const props={bidNoticeId:7,closeAt:null};
    const root=await mount(Sidebar,props);
    t.after(()=>settle(()=>root.unmount()));
    await click(button(active?"알림 받는 중":"입찰공고 알림 받기"));
    await click(document.querySelector('[role="switch"]'));
    await click(button("알림 설정하기"));
    h.status=async()=>{throw Error("offline");};
    h.session.authentication.accessToken="refreshed";
    await settle(()=>root.render(React.createElement(Sidebar,props)));
    assert.equal(signal.aborted,false);
    await settle(()=>pending.resolve({active:!active}));
    assert.equal(document.querySelector('[role="dialog"]'),null);
    assert.equal(button(active?"입찰공고 알림 받기":"알림 받는 중").disabled,false);
    assert.ok(document.body.textContent.includes(active?"공고 알림을 해제했어요!":"공고 알림을 설정했어요!"));
  });
}

test("알림 저장에 실패해도 키보드 초점이 설정 창 안에 남는다", async t=>{
  const h=globalThis.__bidTest=fixture();
  h.write=async()=>{throw Error("offline");};
  const root=await mount(Sidebar,{bidNoticeId:7,closeAt:null});
  t.after(()=>settle(()=>root.unmount()));
  await click(button("입찰공고 알림 받기"));
  await click(document.querySelector('[role="switch"]'));
  button("알림 설정하기").focus();
  await click(button("알림 설정하기"));
  assert.equal(document.activeElement.getAttribute("role"),"dialog");
});

test("알림 저장 실패 후 다음에 하기를 누르면 오류와 초안을 함께 지운다", async t=>{
  const h=globalThis.__bidTest=fixture();
  let writes=0;
  h.write=async()=>{writes++;throw Error("offline");};
  const root=await mount(Sidebar,{bidNoticeId:7,closeAt:null});
  t.after(()=>settle(()=>root.unmount()));
  await click(button("입찰공고 알림 받기"));
  await click(document.querySelector('[role="switch"]'));
  await click(button("알림 설정하기"));
  assert.match(document.querySelector('[role="dialog"]').textContent,/알림 설정을 변경하지 못했어요/);
  await click(button("다음에 하기"));
  assert.equal(document.querySelectorAll('[role="alert"]').length,0);
  await click(button("입찰공고 알림 받기"));
  assert.equal(document.querySelector('[role="switch"]').getAttribute("aria-checked"),"false");
  assert.equal(button("알림 설정하기").disabled,true);
  assert.equal(writes,1);
});

test("alert draft cancellation never writes and failed save stays retryable without changing the active state", async()=>{
  const h=globalThis.__bidTest=fixture(), calls=[], pending=deferred();
  h.write=(token,id,active)=>{calls.push({id,active});return pending.promise;};
  const root=await mount(Sidebar,{bidNoticeId:7,closeAt:null});
  await click(button("입찰공고 알림 받기"));
  assert.equal(button("알림 설정하기").disabled,true);
  await click(document.querySelector('[role="switch"]'));await click(button("다음에 하기"));
  assert.equal(document.querySelector('[role="dialog"]'),null);assert.deepEqual(calls,[]);
  await click(button("입찰공고 알림 받기"));
  assert.equal(document.querySelector('[role="switch"]').getAttribute('aria-checked'),'false');
  await click(document.querySelector('[role="switch"]'));await click(button("알림 설정하기"));
  assert.equal(button("변경 중…").disabled,true);assert.equal(button("다음에 하기").disabled,true);
  assert.equal(document.querySelector('[role="switch"]').disabled,true);
  await settle(()=>pending.reject(Error("offline")));
  assert.match(document.body.textContent,/알림 설정을 변경하지 못했어요/);
  assert.equal(button("알림 설정하기").disabled,false);assert.ok(button("입찰공고 알림 받기"));
  h.write=async(token,id,active)=>{calls.push({id,active});return {active};};
  await click(button("알림 설정하기"));assert.equal(document.querySelector('[role="dialog"]'),null);
  assert.match(document.body.textContent,/공고 알림을 설정했어요/);assert.ok(button("알림 받는 중"));
  assert.deepEqual(calls,[{id:7,active:true},{id:7,active:true}]);
  await click(button("알림 받는 중"));assert.equal(button("알림 설정하기").disabled,true);
  await click(document.querySelector('[role="switch"]'));await click(button("알림 설정하기"));
  assert.deepEqual(calls.at(-1),{id:7,active:false});assert.match(document.body.textContent,/공고 알림을 해제했어요/);
  await settle(()=>root.unmount());
});

test("a known deadline renders on the initial clock tick and never counts below zero", async()=>{
  globalThis.__bidTest=fixture();
  const root=await mount(Sidebar,{bidNoticeId:8,closeAt:new Date(Date.now()+86400000).toISOString()});
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,20));});
  assert.doesNotMatch(document.body.textContent,/일정 확인 중/);assert.match(document.body.textContent,/D-/);
  await settle(()=>root.render(React.createElement(Sidebar,{bidNoticeId:8,closeAt:"2000-01-01T00:00:00Z"})));
  assert.match(document.body.textContent,/입찰 마감/);assert.doesNotMatch(document.body.textContent,/D-/);
  await settle(()=>root.render(React.createElement(Sidebar,{bidNoticeId:8,closeAt:null})));
  assert.match(document.body.textContent,/마감일 미제공/);
  await settle(()=>root.unmount());
});

test("마감 직전 남은 1초를 표시하고 변경된 마감 시각에 맞춰 종료한다", async t => {
  globalThis.__bidTest = fixture();
  const start = Date.parse("2026-12-13T10:00:00+09:00");
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: start });
  const props = ms => ({ bidNoticeId: 8, closeAt: new Date(start + ms).toISOString() });
  const tick = ms => settle(() => t.mock.timers.tick(ms));
  const root = await mount(Sidebar, props(501));
  try {
    await tick(0);
    assert.match(document.body.textContent, /D-000:00:01/);
    await tick(500);
    assert.match(document.body.textContent, /D-000:00:01/);
    await tick(1);
    assert.match(document.body.textContent, /입찰 마감/);

    await settle(() => root.render(React.createElement(Sidebar, props(2501))));
    await tick(0);
    assert.match(document.body.textContent, /D-000:00:02/);
    await tick(1000);
    assert.match(document.body.textContent, /D-000:00:01/);
    await tick(1000);
    assert.match(document.body.textContent, /입찰 마감/);
  } finally {
    await settle(() => root.unmount());
  }
});

test("failed initial alert status keeps saving unavailable until its retry succeeds", async()=>{
  const h=globalThis.__bidTest=fixture();h.status=async()=>{throw Error("offline");};
  const root=await mount(Sidebar,{bidNoticeId:8,closeAt:null});
  assert.match(document.body.textContent,/알림 설정을 확인하지 못했어요/);assert.equal(button("입찰공고 알림 받기").disabled,true);
  h.status=async()=>({active:true});await click(button("다시 시도"));
  assert.equal(button("알림 받는 중").disabled,false);assert.doesNotMatch(document.body.textContent,/확인하지 못했어요/);
  await settle(()=>root.unmount());
});

test("failed participant page disables next and retry requests the same page before advancing", async()=>{
  const h=globalThis.__bidTest=fixture(), calls=[];let failed=false;
  h.participants=async path=>{const p=Number(new URL(path,"http://localhost").searchParams.get("page"));calls.push(p);if(p===1&&!failed){failed=true;throw Error("offline");}return {participants:Array.from({length:6},(_,i)=>({rank:String(p*6+i+1),companyName:"업체"+(p*6+i),ceoName:null,bidAt:null,bidRate:null,bidAmount:null,resultRemark:null})),totalElements:18,hasNext:p<2};};
  const root=await mount(ResultPanel,{bidNoticeId:1,result:{bidResultId:7,bidClsfcNo:"2",rbidNo:"001",resultStatus:"AWARDED",actualOpenAt:null,plannedOpenAt:null,participantCount:18,winner:null,failing:null,rebid:null}});
  assert.match(document.body.textContent,/분류 2 · 재입찰 회차 001 · 낙찰/);
  await click(button("모든 참여업체 순위 보기"));await click(button("다음 참여업체 불러오기"));
  assert.equal(button("다음 참여업체 불러오기").disabled,true);
  await click(button("다시 시도"));await click(button("다음 참여업체 불러오기"));
  assert.deepEqual(calls,[0,1,1,2]);await settle(()=>root.unmount());
});
test("unsupported document preview states its limitation and keeps the download fallback guidance", async()=>{
  globalThis.__bidTest=fixture();const original=globalThis.fetch;
  globalThis.fetch=async()=>new Response(new Uint8Array([1,2,3]));
  const root=await mount(OfficePreview,{url:"http://localhost/file",kind:"HWPX"});
  await settle();assert.match(document.body.textContent,/지원하지 않는 문서/);assert.match(document.body.textContent,/원본 파일을 내려받아/);assert.match(document.body.textContent,/그림·서식·수식 계산은 포함하지 않/);
  await settle(()=>root.unmount());globalThis.fetch=original;
});

test("opening first-place panel does not borrow final winner identity fields", async()=>{
  globalThis.__bidTest=fixture();
  const first={rank:"1",companyName:"개찰 1위",ceoName:"1위 대표",bidAt:null,bidRate:88,bidAmount:100000000,resultRemark:null};
  const result={bidResultId:7,bidClsfcNo:"1",rbidNo:"000",resultStatus:"AWARDED",actualOpenAt:null,plannedOpenAt:null,participantCount:1,openingFirstPlace:first,winner:{companyName:"최종 낙찰업체",businessNo:"1234567890",ceoName:"낙찰 대표",address:"낙찰 주소",phone:null,successfulBidAmount:110000000,successfulBidRate:89},failing:null,rebid:null};
  const root=await mount(ResultPanel,{bidNoticeId:1,result,previewParticipants:[first]});
  assert.match(document.body.textContent,/개찰 1위/);assert.doesNotMatch(document.body.textContent,/최종 낙찰업체|1234567890/);
  assert.equal(document.querySelector("table"),null,"participant table begins collapsed");
  await click(button("모든 참여업체 순위 보기"));assert.ok(document.querySelector("table"));
  await click(button("낙찰업체 상세 ›"));assert.match(document.querySelector('[role="dialog"]').textContent,/최종 낙찰업체/);
  await settle(()=>root.unmount());
});

function awardedResult() {
  const participants = Array.from({ length: 5 }, (_, index) => ({
    rank: String(index + 1), companyName: "참여사" + (index + 1), ceoName: "예시 대표",
    bidAt: "2026-05-28T15:10:00Z", bidRate: 87, bidAmount: 120000000, resultRemark: "정상",
  }));
  const winner = { companyName: "참여사1", businessNo: "1234567890", ceoName: "예시 대표", phone: "000-000-0000", address: "예시 주소", successfulBidAmount: 110000000, successfulBidRate: 89.25 };
  const result = {
    bidResultId: 7, bidClsfcNo: "1", rbidNo: "000", resultStatus: "AWARDED", actualOpenAt: "2026-05-29T10:00:00+09:00",
    participantCount: 5, openingFirstPlace: participants[0], openingFirstPlaceIsWinner: true, winner,
  };
  return { participants, result };
}

test("같은 1순위 낙찰자는 실제 낙찰금액과 개찰금액을 구분하고 2~5위 순위를 펼치고 접는다", async () => {
  const h = globalThis.__bidTest = fixture();
  const { participants, result } = awardedResult();
  const data = { bidNoticeId: 1, sectionCollectionState: {status:"SUCCEEDED",freshness:"CURRENT"}, results: [result], classificationStates: [], completeness: "RESULTS_AVAILABLE" };
  h.participants = async () => ({ participants, totalElements: 5, hasNext: false });
  const root = await mount(ResultCard, { resource: { data, loading: false, error: false, retry() {} } });
  try {
    assert.equal(document.querySelector("h2").textContent, "낙찰결과");
    assert.match(document.body.textContent, /이번 입찰의 1순위 낙찰금액은110,000,000원/);
    assert.match(document.body.textContent, /개찰금액\(1위\)120,000,000원/);
    assert.match(document.body.textContent, /낙찰률89.25%개찰일2026.05.29/);
    assert.match(document.body.textContent, /123-45-67890주소예시 주소연락처000-000-0000/);
    assert.match(document.body.textContent, /참여사1낙찰1순위/);
    assert.equal(document.querySelector("table"), null);
    await click(button("모든 참여업체 순위 보기"));
    assert.match(document.body.textContent, /참여업체 중 상위 5곳만 모아봤어요!/);
    assert.equal(document.querySelector("thead th:last-child").textContent, "실격사유");
    assert.match(document.querySelector("thead th:last-child").title, /정상/);
    assert.deepEqual([...document.querySelectorAll("tbody tr")].map(row => row.cells[0].textContent), ["2위", "3위", "4위", "5위"]);
    assert.equal(document.querySelector("tbody tr").cells[3].textContent, "2026.05.29");
    await click(button("모든 참여업체 순위 접기"));
    assert.equal(document.querySelector("table"), null);
  } finally { await settle(() => root.unmount()); }
});

test("개찰 결과가 늦게 와도 결과 전에만 보이는 카드와 그 카드가 연 창을 걷어내고 스크롤 잠금을 푼다", async () => {
  const h = globalThis.__bidTest = fixture(), late = deferred();
  const { participants, result } = awardedResult();
  h.results = late.promise;
  h.participants = async () => ({ participants, totalElements: 5, hasNext: false });
  const { ReferenceDialog } = await vite.ssrLoadModule("/src/components/ui/reference-dialog.tsx");
  const beforeResults = React.createElement(ReferenceDialog, { title: "용어 설명", onClose() {} });
  const root = await mount(DetailResults, { bidNoticeId: 1, beforeResults });
  try {
    assert.ok(document.querySelector('[role="dialog"]'));
    assert.equal(document.body.style.overflow, "hidden");
    await settle(() => late.resolve({ bidNoticeId: 1, sectionCollectionState: { status: "SUCCEEDED", freshness: "CURRENT" }, results: [result], classificationStates: [], completeness: "RESULTS_AVAILABLE" }));
    assert.equal(document.querySelector('[role="dialog"]'), null);
    // 개찰·낙찰 결과 카드는 상세에서 뺐지만, 개찰이 끝난 공고라는 표시는 남아야 한다.
    assert.doesNotMatch(document.body.textContent, /낙찰결과|개찰·낙찰 결과/);
    assert.ok(document.querySelector('[data-bid-results="true"]'));
    assert.equal(document.body.style.overflow, "");
  } finally { await settle(() => root.unmount()); }
});

test("개찰 결과 조회가 실패하면 다시 시도할 수 있고, 성공하면 결과 전 카드를 걷어낸다", async () => {
  const h = globalThis.__bidTest = fixture();
  const { result } = awardedResult();
  h.results = Promise.reject(new Error("offline"));
  h.results.catch(() => {});
  const root = await mount(DetailResults, { bidNoticeId: 1, beforeResults: "투찰 전 카드" });
  try {
    await settle();
    assert.match(document.body.textContent, /개찰 결과를 불러오지 못했어요/);
    h.results = { bidNoticeId: 1, sectionCollectionState: collectedState, results: [result], classificationStates: [], completeness: "RESULTS_AVAILABLE" };
    await click(button("다시 시도"));
    assert.doesNotMatch(document.body.textContent, /개찰 결과를 불러오지 못했어요|투찰 전 카드/);
    assert.ok(document.querySelector('[data-bid-results="true"]'));
  } finally { await settle(() => root.unmount()); }
});

test("상세 화면은 개찰 결과 수집이 실패하면 다시 시도할 수 있고, 아직 결과가 없을 뿐이면 안내하지 않는다", async () => {
  for (const status of ["FAILED", "PARTIALLY_FAILED"]) {
    const { root } = await mountDetailAmount({ results: { sectionCollectionState: { ...collectedState, status } } });
    try {
      assert.match(document.body.textContent, /개찰 결과를 불러오지 못했어요/);
      globalThis.__bidTest.results = { ...globalThis.__bidTest.results, sectionCollectionState: collectedState };
      await click(button("다시 시도"));
      assert.doesNotMatch(document.body.textContent, /개찰 결과를 불러오지 못했어요/);
    } finally { await settle(() => root.unmount()); }
  }
});

test("데이터 수집안내는 수집이 늦거나 실패해도 노란 안내 없이 기준일·수집일·참조번호만 보여 준다", async () => {
  const { root } = await mountDetailAmount({ amount: { baseAmountCollectionState: { ...collectedState, status: "FAILED", freshness: "STALE" } } });
  try {
    const card = [...document.querySelectorAll("section")].find(section => section.querySelector("h2")?.textContent === "데이터 수집안내");
    assert.equal(card.querySelector('[role="status"]'), null);
    assert.match(card.textContent, /기준일.*수집일.*참조번호/);
  } finally { await settle(() => root.unmount()); }
});

test("상위 업체 표에 일반 비고 또는 미제공 값이 있으면 비고로 안내하고 원문을 유지한다", async () => {
  for (const remark of ["적격심사 대상", null]) {
    const { participants, result } = awardedResult();
    participants[2].resultRemark = remark;
    const root = await mount(ResultPanel, { bidNoticeId: 1, result, previewParticipants: participants });
    try {
      await click(button("모든 참여업체 순위 보기"));
      const heading = document.querySelector("thead th:last-child");
      assert.equal(heading.textContent, "비고");
      assert.equal(heading.title, "");
      assert.deepEqual([...document.querySelectorAll("tbody td:last-child")].map(cell => cell.textContent), ["정상", remark ?? "-", "정상", "정상"]);
    } finally { await settle(() => root.unmount()); }
  }
});

test("같은 이름이어도 서버의 낙찰 일치 확인과 1순위가 모두 있어야 낙찰자 정보를 함께 표시한다", async () => {
  const { participants, result } = awardedResult();
  result.winner.successfulBidAmount = result.openingFirstPlace.bidAmount;
  for (const variation of [
    { openingFirstPlaceIsWinner: false }, { openingFirstPlaceIsWinner: null }, { openingFirstPlaceIsWinner: undefined },
    { openingFirstPlace: null }, { resultStatus: "AWARD_PENDING" }, { resultStatus: "REBID" }, { winner: null },
  ]) {
    const root = await mount(ResultPanel, { bidNoticeId: 1, result: { ...result, ...variation }, previewParticipants: participants });
    try {
      assert.match(document.body.textContent, /개찰 1순위 투찰금액/);
      assert.doesNotMatch(document.body.textContent, /참여사1낙찰1순위|예시 주소|123-45-67890/);
      if (variation.winner !== null) {
        await click(button("낙찰업체 상세 ›"));
        assert.match(document.querySelector('[role="dialog"]').textContent, /예시 주소/);
      }
    } finally { await settle(() => root.unmount()); }
  }
});

test("참여업체가 적으면 이미 표시한 1위만 제외하고 공동 순위나 6위 이상은 모든 행을 유지한다", async () => {
  const { participants, result } = awardedResult();
  for (const [ranks, expected] of [
    [["1","2","3"], ["참여사2","참여사3"]],
    [["1","1","3","4","5"], ["참여사1","참여사2","참여사3","참여사4","참여사5"]],
    [["1","2","3","4","5","6"], ["참여사1","참여사2","참여사3","참여사4","참여사5","참여사6"]],
  ]) {
    const rows = ranks.map((rank, i) => ({ ...participants[i % 5], rank, companyName: "참여사" + (i + 1) }));
    const root = await mount(ResultPanel, { bidNoticeId: 1, result: { ...result, participantCount: rows.length }, previewParticipants: rows });
    try {
      await click(button("모든 참여업체 순위 보기"));
      assert.deepEqual([...document.querySelectorAll("tbody tr")].map(row => row.cells[1].textContent), expected);
      assert.equal(document.querySelector("thead th:last-child").textContent, "비고");
      assert.doesNotMatch(document.body.textContent, /상위 5곳만/);
    } finally { await settle(() => root.unmount()); }
  }
});

test("latest company banner follows real pending proposals and ignores the previous company response", async()=>{
  const h=globalThis.__bidTest=fixture(), pending=deferred();
  h.session.authentication.companyContext={companyId:77,role:"ADMIN"};
  h.proposals=()=>pending.promise;
  const root=await mount(Board);
  assert.doesNotMatch(document.body.textContent,/새로 확인된 우리 회사/);
  h.session={...session(1),authentication:{...session(1).authentication,companyContext:{companyId:88,role:"ADMIN"}}};
  h.proposals=async()=>({items:[]});
  await settle(()=>root.render(React.createElement(Board)));
  await settle(()=>pending.resolve({items:[{items:[{status:"PENDING"}]}]}));
  assert.doesNotMatch(document.body.textContent,/새로 확인된 우리 회사/);
  h.session={...session(1),authentication:{...session(1).authentication,companyContext:{companyId:99,role:"ADMIN"}}};
  h.proposals=async()=>({items:[{items:[{status:"PENDING"}]}]});
  await settle(()=>root.render(React.createElement(Board)));
  assert.match(document.body.textContent,/새로 확인된 우리 회사/);
  assert.ok(document.querySelector('a[href="/my/company"]'));
  await settle(()=>root.unmount());
});

test("detail sections consume base amounts, expose collection failure, and label related item criteria", async()=>{
  const h=globalThis.__bidTest=fixture();
  const state={status:"SUCCEEDED",freshness:"CURRENT",reasonCode:"COLLECTION_COMPLETED",lastSuccessfulAt:null,lastAttemptedAt:null,sourceVersionAt:null};
  h.base={sectionCollectionState:state,items:[{bidClsfcNo:"1",availability:"PROVIDED",baseAmount:1234,evaluationBaseAmount:null,pureConstructionCost:null,availableAmount:null,reservePriceRangeBeginRate:null,reservePriceRangeEndRate:null,difficultyCoefficient:null,otherGeneralExpenseBaseRate:null,generalManagementBaseRate:null,profitBaseRate:null,laborCostBaseRate:null,environmentConservationCost:null,subcontractPaymentGuaranteeFee:null,baseAmountOpenedAt:null,sourceInputAt:null,observedAt:null}]};
  h.results={results:[],noticeLevelState:null,sectionCollectionState:{...state,status:"FAILED",freshness:"STALE"},completeness:"NOT_EVALUATED"};
  h.related={relationType:"DETAILED_ITEM",items:[{bidNoticeId:9,bidClsfcNo:null,knownClassificationCount:0,noticeName:"관련 품목",bidType:"GOODS",participationRegionDisplayName:null,noticePublishedAt:null,projectAmount:null,projectAmountAvailability:"SOURCE_NOT_PROVIDED"}]};
  const root=await mount(() => React.createElement(React.Fragment,null,React.createElement(ResultCard,{resource:{data:h.results,loading:false,error:false,retry(){}}}),React.createElement(DetailSections,{bidNoticeId:1,noticeStatus:"NORMAL",returnTo:"/bids"})));
  assert.match(document.body.textContent,/기초금액 세부정보/);assert.match(document.body.textContent,/1,234원/);
  assert.match(document.body.textContent,/일부 정보를 수집하지 못했어요/);
  assert.match(document.body.textContent,/같은 세부품목 최근공고/);assert.doesNotMatch(document.body.textContent,/같은업종 최근공고/);
  await settle(()=>root.unmount());
});


test("세부 금액이 없어도 기초금액 수집이 실패했으면 안내와 다시 확인을 남긴다", async () => {
  const h = globalThis.__bidTest = fixture();
  h.base = { sectionCollectionState: { status: "FAILED", freshness: "STALE", lastSuccessfulAt: null }, items: [] };
  h.related = { items: [] };
  const root = await mount(DetailSections, { bidNoticeId: 1, noticeStatus: "NORMAL", returnTo: "/bids" });
  try {
    assert.match(document.body.textContent, /기초금액 세부정보/);
    assert.match(document.body.textContent, /일부 정보를 수집하지 못했어요/);
    assert.ok(button("다시 확인"));
  } finally { await settle(() => root.unmount()); }
});

test("confirmed empty sections do not add cards but collection warnings and inconsistent totals remain visible", async()=>{
  const h=globalThis.__bidTest=fixture();
  const current={status:"SUCCEEDED",freshness:"CURRENT",reasonCode:"COLLECTION_COMPLETED",lastSuccessfulAt:null,lastAttemptedAt:null,sourceVersionAt:null};
  const empty={status:"NO_ROWS",sectionCollectionState:current,items:[],totalElements:0,summary:{itemCount:0}};
  const cases=[
    [empty,false],
    [{...empty,status:"HAS_ROWS"},true],
    [{...empty,totalElements:1},true],
    [{...empty,summary:{itemCount:1}},true],
    ...[{status:"FAILED",freshness:"STALE"},{status:"PENDING",freshness:"NO_SUCCESS"},{status:"SUCCEEDED",freshness:"STALE"}].map(state=>[{...empty,sectionCollectionState:{...current,...state}},true]),
  ];
  for(const [response,visible] of cases){
    h.purchase=response;
    const root=await mount(DetailItems,{bidNoticeId:3,bidType:"SERVICE",contractMethodLabel:"일반경쟁"});
    assert.equal(document.body.textContent.includes("품목정보"),visible,JSON.stringify(response));
    await settle(()=>root.unmount());
  }
});

test("empty construction capability response hides the card while failures remain retryable and real limits remain visible", async()=>{
  const h=globalThis.__bidTest=fixture(), pending=deferred();
  h.capability=()=>pending.promise;
  const root=await mount(DetailItems,{bidNoticeId:1,bidType:"CONSTRUCTION",contractMethodLabel:"일반경쟁"});
  assert.match(document.body.textContent,/정보를 불러오는 중/);
  await settle(()=>pending.reject(Error("offline")));
  assert.match(document.body.textContent,/정보를 불러오지 못했어요/);
  h.capability=async()=>({bidNoticeId:1,limits:[]});
  await click(button("다시 시도"));
  assert.doesNotMatch(document.body.textContent,/시공능력 제한|제한이 없어요/);
  h.capability=async()=>({bidNoticeId:2,limits:[{groupNo:1,sequenceNo:1,rawIndustryName:"토목공사업",rawIndustryCode:"0001",requiredAmountKrw:100000000,matchedIndustry:null,displaySubcategoryName:null}]});
  await settle(()=>root.render(React.createElement(DetailItems,{bidNoticeId:2,bidType:"CONSTRUCTION",contractMethodLabel:"일반경쟁"})));
  assert.match(document.body.textContent,/시공능력 제한.*토목공사업.*업종코드 0001.*100,000,000원/s);
  await settle(()=>root.unmount());
});

test("purchase table opens and closes, separates units, and never invents a total from unavailable or unsafe values", async()=>{
  const h=globalThis.__bidTest=fixture();
  const state={status:"SUCCEEDED",freshness:"CURRENT",reasonCode:"COLLECTION_COMPLETED",lastSuccessfulAt:null,lastAttemptedAt:null,sourceVersionAt:null};
  const item={bidClsfcNo:"1",productSequenceNo:1,detailedItemName:"식탁",itemClassificationName:null,specification:"6인용",deliveryPlace:"학교",quantity:2,unit:"set",unitPrice:54133200,unitPriceAvailability:"PROVIDED"};
  h.purchase={sectionCollectionState:state,summary:{itemCount:4,totalQuantity:null,totalAmount:null,totalAmountAvailability:"SOURCE_NOT_PROVIDED",minUnitPrice:0,maxUnitPrice:54133200,unitPriceRangeAvailability:"PROVIDED"},items:[item,{...item,productSequenceNo:2,quantity:0},{...item,productSequenceNo:3,unitPriceAvailability:"SOURCE_NOT_PROVIDED"},{...item,productSequenceNo:4,quantity:Number.MAX_SAFE_INTEGER}],size:100,totalPages:1};
  const root=await mount(MoneyMode,{children:React.createElement(DetailItems,{bidNoticeId:4,bidType:"GOODS",contractMethodLabel:"일반경쟁"})});
  assert.equal(document.querySelector("table"),null);
  await click(button("전체 품목 리스트 보기"));
  assert.deepEqual([...document.querySelectorAll("th")].map(n=>n.textContent),["No.","품목","수량","단위","단가(원)","합계(원)"]);
  const rows=[...document.querySelectorAll("tbody tr")];
  assert.equal(rows[0].children[2].textContent,"2");assert.equal(rows[0].children[3].textContent,"set");
  assert.match(rows[0].children[5].textContent,/108,266,400/);assert.match(rows[1].children[5].textContent,/^0/);
  assert.equal(rows[2].children[5].textContent,"-");assert.equal(rows[3].children[5].textContent,"-");
  assert.equal(rows[0].children[1].title,"6인용 · 학교");
  await click(button("원"));
  assert.equal(document.querySelector("[data-money-mode]").dataset.moneyMode,"compact");
  assert.equal(rows[0].children[4].textContent,"54,133,200");assert.equal(rows[0].children[5].textContent,"108,266,400");
  assert.ok([...document.querySelectorAll("dd")].some(n=>n.textContent==="0 ~ 54,133,200"));
  await click(button("전체 품목 리스트 접기"));assert.equal(document.querySelector("table"),null);
  await settle(()=>root.unmount());
});

test("공고 상세 시안은 정정 입찰에서만 별도 자격사항을 표시하고 첨부파일은 항상 유지한다", async () => {
  const { FigmaBidDetail } = await vite.ssrLoadModule("/src/features/reference-preview/figma-bid-detail.tsx");
  const { bidDetailFrames } = await vite.ssrLoadModule("/src/data/reference-preview/figma-coverage.ts");
  const withQualification = new Set(["2201:18876", "2208:20632", "2210:18751", "2210:20332", "2210:20928", "2210:20628"]);
  for (const frameId of bidDetailFrames) {
    const root = await mount(FigmaBidDetail, { frameId });
    try {
      const files = document.querySelector('section[aria-label="첨부파일"]');
      assert.ok(files, frameId);
      const actions = [...files.querySelectorAll("button")].map(b => b.textContent);
      assert.equal(actions.filter(text => text === "다운로드").length, 3, frameId);
      assert.equal(actions.filter(text => text === "미리보기").length, withQualification.has(frameId) ? 0 : 3, frameId);
      const qualification = document.querySelector('section[aria-label="자격사항"]');
      assert.equal(Boolean(qualification), withQualification.has(frameId), frameId);
      for (const name of ["금액정보", "입찰정보", "입찰조건", "공고원문"]) {
        assert.equal(Boolean(document.querySelector(`section[aria-label="${name}"]`)), withQualification.has(frameId), frameId);
      }
      if (qualification) {
        assert.ok(qualification.nextElementSibling === files);
        assert.equal(files.nextElementSibling.getAttribute("aria-label"), "공고원문");
        const items = document.querySelector('section[aria-label="품목정보"]');
        assert.equal(Boolean(items), ["2210:20332", "2210:20928", "2210:20628"].includes(frameId));
        if (items) assert.equal(items.nextElementSibling.getAttribute("aria-label"), "입찰조건");
        await click(qualification.querySelector("button"));
        assert.equal(qualification.querySelector("button").textContent, "접기");
      }
    } finally {
      await act(async () => root.unmount());
    }
  }
});

test("같은 업종 최근공고 카드를 열면 카드에 적힌 공고의 상세가 나온다", async () => {
  const { FigmaBidDetail } = await vite.ssrLoadModule("/src/features/reference-preview/figma-bid-detail.tsx");
  const { default: openPreview } = await vite.ssrLoadModule("/src/app/preview/[...screen]/page.preview.tsx");
  const root = await mount(FigmaBidDetail, { frameId: "2181:69353" });
  try {
    const cards = [...document.querySelectorAll('section[aria-label="같은업종 최근공고"] a')];
    assert.equal(cards.length, 3);
    for (const card of cards) {
      const title = card.querySelector("h3").textContent;
      assert.equal(title, "동해 북평성당 보수공사");
      assert.ok(card.pathname.startsWith("/preview/bids/"));
      const screen = card.pathname.slice("/preview/".length).split("/");
      const detail = await openPreview({ params: Promise.resolve({ screen }) });
      await act(async () => root.render(detail));
      assert.equal(document.querySelector("h1").textContent, title);
    }
  } finally {
    await act(async () => root.unmount());
  }
});

test("물품 금액을 바꾼 시안도 품목은 접힌 상태에서 시작하고 직접 펼칠 수 있다", async () => {
  const { FigmaBidDetail } = await vite.ssrLoadModule("/src/features/reference-preview/figma-bid-detail.tsx");
  const root = await mount(FigmaBidDetail, { frameId: "2196:21950" });
  try {
    const items = document.querySelector('section[aria-label="품목정보"]');
    assert.equal(Boolean(items.querySelector("table")), false);
    await click(button("전체 품목 리스트 보기"));
    assert.ok(items.querySelector("table"));
    await click(button("전체 품목 리스트 접기"));
    assert.equal(Boolean(items.querySelector("table")), false);
  } finally {
    await act(async () => root.unmount());
  }
});

test("정정 물품에서 숫자와 원을 전환하면 금액과 품목 합계가 함께 바뀌고 목록도 펼쳤다 접을 수 있다", async () => {
  const { FigmaBidDetail } = await vite.ssrLoadModule("/src/features/reference-preview/figma-bid-detail.tsx");
  const root = await mount(FigmaBidDetail, { frameId: "2210:20332" });
  try {
    const items = document.querySelector('section[aria-label="품목정보"]');
    const checkAmounts = (unit, amount, total) => {
      assert.equal(button(unit).getAttribute("aria-pressed"), "true");
      const prices = document.querySelectorAll('section[aria-label="금액정보"] dd');
      assert.deepEqual([prices[0].textContent, prices[1].textContent], [amount, amount]);
      assert.equal(document.querySelector('section[aria-label="입찰정보"] dd').textContent, amount);
      assert.equal(items.querySelector("p + p").textContent, total);
    };

    checkAmounts("숫자", "1,000,000,000원", "108,266,400");
    assert.equal(items.querySelector("table"), null);
    await click(button("원"));
    checkAmounts("원", "10억 원", "1.08억 원");
    await click(button("전체 품목 리스트 보기"));
    assert.equal(items.querySelector("tbody td:last-child").textContent, "108,266,400");
    await click(button("숫자"));
    checkAmounts("숫자", "1,000,000,000원", "108,266,400");
    await click(button("전체 품목 리스트 접기"));
    assert.equal(items.querySelector("table"), null);
  } finally {
    await settle(() => root.unmount());
  }
});

test("실제 정정 공고는 개찰 결과가 나올 때만 별도 자격 안내를 숨기고 입찰 조건과 원문을 유지한다", async () => {
  const { BidDetailView } = await vite.ssrLoadModule("/src/components/bids/bid-detail-view.tsx");
  const { readReferenceBidDetail } = await vite.ssrLoadModule("/src/data/reference-preview/bids.ts");
  const result = {
    bidResultId: 7, bidClsfcNo: "1", rbidNo: "000", resultStatus: "AWARDED",
    actualOpenAt: null, plannedOpenAt: null, participantCount: 0, winner: null, failing: null, rebid: null,
    openingResultMessage: null, openingFirstPlace: null, recheck: null,
  };
  for (const [status, published] of [["NORMAL", false], ["MODIFIED", false], ["MODIFIED", true]]) {
    const detail = readReferenceBidDetail();
    const noticeUrl = "https://www.g2b.go.kr/";
    detail.header = { ...detail.header, status, noticeUrl, changeReason: "개찰일시 변경" };
    detail.sourceKey = { ...detail.sourceKey, bidNtceOrd: status === "MODIFIED" ? "003" : "000" };
    const h = globalThis.__bidTest = fixture();
    h.capability = async () => ({ bidNoticeId: detail.id, limits: [] });
    h.results = {
      bidNoticeId: detail.id, results: published ? [result] : [],
      completeness: published ? "RESULTS_AVAILABLE" : "NOT_PUBLISHED",
      noticeLevelState: null, classificationStates: [],
      sectionCollectionState: {
        status: "SUCCEEDED", freshness: "CURRENT", reasonCode: "COLLECTION_COMPLETED",
        lastAttemptedAt: null, lastSuccessfulAt: null, sourceVersionAt: null,
      },
    };
    const root = await mount(BidDetailView, { detail, returnTo: "/bids", supplementaryContent: "첨부파일" });
    try {
      const headings = [...document.querySelectorAll("h2")];
      const badge = [...document.querySelectorAll("span")].find(el => el.textContent === "3차 정정 변경 사유: 개찰일시 변경");
      assert.equal(Boolean(badge), status === "MODIFIED");
      if (badge) assert.equal(badge.title, "개찰일시 변경");
      const qualification = headings.find(h => h.textContent === "자격사항")?.closest("section");
      assert.equal(Boolean(qualification), status === "MODIFIED");
      assert.equal(Boolean(document.querySelector('[data-bid-results="true"]')), published);
      assert.equal(Boolean(document.querySelector('[data-testid="bid-price-section"]')), !published);
      if (qualification) {
        // JSDOM에서는 중첩 스타일 대신 실제 카드와 결과가 같은 상세 그룹의 숨김 조건을 만족하는지 확인한다.
        assert.equal(qualification.matches('[class~="group/detail"]:has([data-bid-results="true"]) [class~="group-has-[[data-bid-results=true]]/detail:hidden"]'), published);
      }
      assert.ok(headings.some(h => h.textContent === "입찰조건 및 자격"));
      assert.equal(document.querySelector('[aria-label="나라장터 원문 열기"]').href, noticeUrl);
    } finally {
      await settle(() => root.unmount());
    }
  }
});

const collectedState = { status: "SUCCEEDED", freshness: "CURRENT", reasonCode: "COLLECTION_COMPLETED", lastAttemptedAt: null, lastSuccessfulAt: null, sourceVersionAt: null };
const baseAmountItem = (bidClsfcNo, baseAmount, availability = "PROVIDED") => ({
  bidClsfcNo, availability, baseAmount, observedAt: null, evaluationBaseAmount: null, pureConstructionCost: null, availableAmount: null, baseAmountOpenedAt: null, sourceInputAt: null,
  reservePriceRangeBeginRate: null, reservePriceRangeEndRate: null, difficultyCoefficient: null, otherGeneralExpenseBaseRate: null, generalManagementBaseRate: null, profitBaseRate: null,
  laborCostBaseRate: null, environmentConservationCost: null, subcontractPaymentGuaranteeFee: null, remark1: null, remark2: null,
});
/** 상세 응답과 분류별 기초금액 응답으로 화면을 띄우고 맨 위 기초금액 카드의 글자를 읽는다. */
async function mountDetailAmount({ bidType = "SERVICE", selected = null, amount, items = [], load, results }) {
  const { BidDetailView } = await vite.ssrLoadModule("/src/components/bids/bid-detail-view.tsx");
  const { readReferenceBidDetail } = await vite.ssrLoadModule("/src/data/reference-preview/bids.ts");
  const detail = readReferenceBidDetail();
  detail.header = { ...detail.header, bidType };
  detail.classificationContext = { ...detail.classificationContext, selectedBidClsfcNo: selected };
  detail.amount = { ...detail.amount, basePrice: null, baseAmountPublicationStatus: "PUBLISHED", baseAmountCollectionState: collectedState, ...amount };
  const h = globalThis.__bidTest = fixture();
  h.baseCalls = [];
  h.baseLoad = (...args) => { h.baseCalls.push(args.slice(0, 2)); return load ? load() : Promise.resolve({ sectionCollectionState: collectedState, items }); };
  h.related = { items: [] };
  h.results = { results: [], noticeLevelState: null, sectionCollectionState: collectedState, completeness: "NOT_PUBLISHED", ...results };
  h.purchase = { status: "NO_ROWS", sectionCollectionState: collectedState, items: [], totalElements: 0, summary: { itemCount: 0 } };
  h.capability = async () => ({ bidNoticeId: detail.id, limits: [] });
  const root = await mount(BidDetailView, { detail, returnTo: "/bids" });
  const card = () => [...document.querySelectorAll("section")].find(section => section.querySelector("h2")?.textContent === "기초금액").querySelector("p").textContent;
  const render = next => settle(() => root.render(React.createElement(BidDetailView, { detail: next, returnTo: "/bids" })));
  return { root, card, detail, render, calls: h.baseCalls };
}

test("발주기관 카드는 개찰 분석을 모은 이름, 곧 수요기관 이름으로 기관 분석에 이어진다", async () => {
  const { root, detail, render } = await mountDetailAmount({});
  const { noticeAgency, demandAgency } = detail.agencies;
  const link = () => [...document.querySelectorAll("a")].find(a => a.textContent === "이 기관의 개찰 분석 보기")?.getAttribute("href");
  try {
    for (const [notice, demand, expected] of [["조달청", "한빛시", "한빛시"], ["한빛시", null, "한빛시"], [null, null, undefined]]) {
      await render({ ...detail, agencies: { noticeAgency: { ...noticeAgency, name: notice }, demandAgency: { ...demandAgency, name: demand } } });
      assert.equal(link(), expected && `/analysis/agencies?keyword=${encodeURIComponent(expected)}`);
    }
  } finally { await settle(() => root.unmount()); }
});

test("용역·물품 상세는 고른 분류의 공개된 기초금액을 보여 준다", async () => {
  for (const { bidType, items, selected, expected } of [
    { items: [baseAmountItem("0", 98126000)], selected: "0", expected: /^98,126,000원/ },
    { bidType: "GOODS", items: [baseAmountItem("1", 45000000)], selected: "1", expected: /^45,000,000원/ },
    { items: [baseAmountItem("1", 1000), baseAmountItem("2", 2000)], selected: "2", expected: /^2,000원/ },
    { items: [baseAmountItem("1", 236.5)], selected: "1", expected: /^236\.5원/ },
    { items: [baseAmountItem("0", 34996000)], selected: null, expected: /^34,996,000원/ },
  ]) {
    const { root, card, detail, calls } = await mountDetailAmount({ bidType, items, selected });
    try {
      assert.match(card(), expected);
      assert.deepEqual(calls, [[detail.id, selected ?? undefined]], "위 카드와 아래 세부정보는 한 번 조회한 값을 함께 쓴다");
    } finally { await settle(() => root.unmount()); }
  }
});

test("분류를 하나로 정할 수 없으면 금액을 만들지 않고 분류별 금액을 안내한다", async () => {
  const { root, card } = await mountDetailAmount({ items: [baseAmountItem("1", 1000), baseAmountItem("2", 2000)] });
  try {
    assert.equal(card(), "분류마다 달라요. 아래 기초금액 세부정보에서 확인해 주세요.");
    const details = [...document.querySelectorAll("h2")].find(heading => heading.textContent === "기초금액 세부정보").closest("section");
    assert.match(details.textContent, /1,000원/);
    assert.match(details.textContent, /2,000원/);
  } finally { await settle(() => root.unmount()); }
});

for (const [label, change] of [
  ["분류", detail => ({ ...detail, classificationContext: { ...detail.classificationContext, selectedBidClsfcNo: "2" } })],
  // 분류 번호는 그대로 두어 공고 번호가 달라진 것만으로 이전 금액을 버리는지 본다.
  ["공고", detail => ({ ...detail, id: detail.id + 1 })],
]) test(`다른 ${label}로 바꾼 뒤 조회가 실패하면 이전 금액을 보여 주지 않는다`, async () => {
  let fails = false;
  const { root, card, detail, render } = await mountDetailAmount({
    selected: "1", load: async () => { if (fails) throw new Error("offline"); return { sectionCollectionState: collectedState, items: [baseAmountItem("1", 1000)] }; },
  });
  try {
    assert.match(card(), /^1,000원/);
    fails = true;
    await render(change(detail));
    assert.equal(card(), "금액을 불러오지 못했어요.");
    assert.doesNotMatch(document.body.textContent, /1,000원/);
  } finally { await settle(() => root.unmount()); }
});

test("분류별 기초금액을 읽는 동안과 실패했을 때 미공개로 말하지 않고 다시 시도하면 금액이 나온다", async () => {
  const pending = deferred(); let load = () => pending.promise;
  const { root, card } = await mountDetailAmount({ selected: "0", load: () => load() });
  try {
    assert.equal(card(), "불러오는 중이에요.");
    await settle(() => pending.reject(new Error("offline")));
    assert.equal(card(), "금액을 불러오지 못했어요.");
    load = async () => ({ sectionCollectionState: collectedState, items: [baseAmountItem("0", 98126000)] });
    await click(button("다시 시도"));
    assert.match(card(), /^98,126,000원/);
  } finally { await settle(() => root.unmount()); }
});

test("공사 공고와 아직 공개되지 않은 기초금액은 전과 같이 표시한다", async () => {
  for (const [input, expected] of [
    [{ bidType: "CONSTRUCTION", amount: { basePrice: 5000 } }, /^5,000원/],
    [{ bidType: "CONSTRUCTION", amount: { baseAmountPublicationStatus: "UNCHECKED" } }, /^미공개$/],
    [{ amount: { baseAmountPublicationStatus: "UNCHECKED" } }, /^미공개$/],
    [{ amount: { baseAmountPublicationStatus: "RECHECK_EXHAUSTED" } }, /^미공개$/],
    [{ amount: { baseAmountPublicationStatus: "UNCHECKED", baseAmountCollectionState: { ...collectedState, status: "PENDING" } } }, /^-$/],
    // 공고에는 공개된 금액이 있지만 고른 분류의 금액만 원문에 없는 경우다.
    [{ selected: "2", items: [baseAmountItem("2", null, "SOURCE_NOT_PROVIDED")] }, /^미공개$/],
  ]) {
    const { root, card } = await mountDetailAmount(input);
    try { assert.match(card(), expected); } finally { await settle(() => root.unmount()); }
  }
});
