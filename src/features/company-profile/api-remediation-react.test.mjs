import assert from "node:assert/strict";
import test, { before, after } from "node:test";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import React, { act, useState } from "react";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const cacheDir = mkdtempSync(path.join(tmpdir(), "mate-company-remediation-"));
let dom, vite, Controller, Screen, Leave, Access, Detail, CapabilityManager, Performance, DigitAmount, createRoot;
const virtual = {
 "next/navigation": 'export function useRouter(){return {push:(href)=>globalThis.__companyNavigation?.push(href),replace:(href)=>globalThis.__companyReplacements?.push(href),refresh:()=>{}}} export function useSearchParams(){return new URLSearchParams()}',
 "next/link": 'import React from "react"; export default function Link({children,...p}) {return React.createElement("a",p,children)}',
 "next/image": 'import React from "react"; export default function Image({fill,priority,unoptimized,...p}) {return React.createElement("img",p)}',
 "@/components/ui/file-preview": 'import React from "react"; export function FilePreview({url}) {return React.createElement("div",{"data-preview-url":url},"문서 미리보기")}',
 "@/features/team-preview/company-team-access": 'export function useCompanyTeamSession(){return globalThis.__companySession} export function CompanyTeamAccess({children}){return children}',
 "@/features/auth/session/auth-session-provider": 'export function useAuthSession(){return globalThis.__companyAuth}',
};
before(async () => {
 dom = new JSDOM("<!doctype html><html><body></body></html>", {url:"http://localhost/my/company"});
 for (const [key,value] of Object.entries({window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,HTMLInputElement:dom.window.HTMLInputElement,Event:dom.window.Event,MouseEvent:dom.window.MouseEvent,IS_REACT_ACT_ENVIRONMENT:true})) Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
 ({createRoot}=await import("react-dom/client"));
 globalThis.__companySession={accessToken:"test-token",accountId:42,companyId:77,hasPermission:()=>true,refreshContext:async()=>{}};
 vite=await createServer({root:PROJECT_ROOT,cacheDir,appType:"custom",logLevel:"silent",server:{middlewareMode:true},resolve:{alias:[...Object.keys(virtual).map(find=>({find,replacement:`virtual:company:${find}`})),{find:"@",replacement:path.join(PROJECT_ROOT,"src")}]},plugins:[{name:"company-tests",enforce:"pre",resolveId(id){return id.startsWith("virtual:company:")?`\0${id}`:null},load(id){return id.startsWith("\0virtual:company:")?virtual[id.slice("\0virtual:company:".length)]:null}}]});
 ({CompanyProfileController:Controller}=await vite.ssrLoadModule("/src/features/company-profile/company-profile-controller.tsx"));
 ({CompanyProfileScreen:Screen}=await vite.ssrLoadModule("/src/features/company-profile/company-profile-screen.tsx"));
 ({CompanyMembershipLeave:Leave}=await vite.ssrLoadModule("/src/features/team-preview/company-membership-leave.tsx"));
 ({CompanyTeamAccess:Access}=await vite.ssrLoadModule("/src/features/team-preview/company-team-access.tsx"));
 ({CompanyCapabilityManager:CapabilityManager,CompanyProcurementPerformance:Performance}=await vite.ssrLoadModule("/src/features/company-profile/company-profile-extra.tsx"));
 ({CompanyDocumentDetail:Detail}=await vite.ssrLoadModule("/src/features/company-documents/company-document-detail.tsx"));
 ({DigitAmountInput:DigitAmount}=await vite.ssrLoadModule("/src/components/ui/digit-amount-input.tsx"));
});
after(async()=>{await vite?.close();dom?.window.close();rmSync(cacheDir,{recursive:true,force:true});});
const ok=data=>Response.json({isSuccess:true,data});
const basic=()=>({companyId:77,companyName:"테스트 회사",businessNumber:"1234567890",representativeName:"대표",verificationStatus:"VERIFIED",address:{baseAddress:"부산광역시 해운대구",detailAddress:"테스트로 3",zipCode:null},telephoneNumber:"051-111-2222",establishedYear:2019,primaryIndustry:{code:"4991",name:"지붕판금"},updatedAt:"2026-10-19T00:00:00Z"});
const capabilities=()=>({asOf:null,representativeStatus:"SELECTED",representativeAssessmentId:"a",unmappedObservationCount:0,industries:[{industryId:8,industryCode:"4991",industryName:"지붕판금",assessments:[{assessmentId:"a",version:1,assessmentSubjectName:"기본 실적",amountKrw:"100",assessmentYear:2025,representativeLicense:false}]}]});
const proposal=version=>({proposalId:"p",version,status:"PENDING",detectedAt:"2026-10-19T00:00:00Z",items:[{itemId:"i",version,status:"PENDING",fieldType:"CAPABILITY_AMOUNT",target:{assessmentSubjectName:"기본 실적"},beforeValue:{amountKrw:"100"},afterValue:{amountKrw:version===1?"200":"300"}}]});
const regions = [
 {code:"26", name:"부산광역시", fullName:"부산광역시", parentCode:null, depth:1},
 {code:"26350", name:"해운대구", fullName:"부산광역시 해운대구", parentCode:"26", depth:2},
 {code:"41", name:"경기도", fullName:"경기도", parentCode:null, depth:1},
 {code:"41105", name:"북부출장소", fullName:"북부출장소", parentCode:"41", depth:2},
 {code:"41110", name:"수원시", fullName:"경기도 수원시", parentCode:"41", depth:2},
 {code:"41117", name:"수원시 영통구", fullName:"경기도 수원시 영통구", parentCode:"41", depth:2},
 {code:"51", name:"강원특별자치도", fullName:"강원특별자치도", parentCode:null, depth:1},
 {code:"51105", name:"동해출장소", fullName:"동해출장소", parentCode:"51", depth:2},
 {code:"36", name:"세종특별자치시", fullName:"세종특별자치시", parentCode:null, depth:1},
 {code:"36110", name:"세종특별자치시", fullName:"세종특별자치시", parentCode:"36", depth:2},
];
const data=()=>({basic:basic(),capabilities:capabilities(),certifications:{items:[]},preference:null,proposals:[]});
async function mounted(t,element){const div=document.createElement("div");document.body.append(div);const root=createRoot(div);t.after(async()=>{await act(async()=>root.unmount());div.remove()});await act(async()=>root.render(element));await settle();return root;}
async function settle(){await act(async()=>{await delay(15)});}
function button(text){const el=[...document.querySelectorAll("button")].find(b=>b.getAttribute("aria-label")===text||b.textContent.trim()===text||b.textContent.includes(text));assert.ok(el,`button missing ${text}`);return el;}
async function click(el){await act(async()=>el.dispatchEvent(new window.MouseEvent("click",{bubbles:true})));await settle();}
function profileServer(t,{decision,contact,partial=false,dataStatuses,performances=()=>[]}={}){let p=1;let basicReads=0;let certReads=0;t.mock.method(globalThis,"fetch",async(url,init={})=>{const path=new URL(url).pathname;if(path==="/api/v1/regions")return ok({items:regions});if(path.endsWith("/decisions")){p=2;return decision?.(JSON.parse(init.body))??ok({proposal:proposal(2),conflictReason:null});}if(path.endsWith("/contact-information"))return contact?.(JSON.parse(init.body))??ok({telephoneNumber:"new"});if(path.endsWith("/companies/77")){basicReads++;return ok({...basic(),telephoneNumber:basicReads>1?"051-999-8888":basic().telephoneNumber});}if(path.endsWith("construction-capability-assessments"))return ok(capabilities());if(path.endsWith("public-certifications"))return partial && certReads++===0 ? Response.json({isSuccess:false},{status:503}) : ok({items:[]});if(path.endsWith("bid-notice-preferences"))return ok({preferredBidNoticeAmountRange:null});if(path.endsWith("profile-change-proposals"))return ok({items:[proposal(p)],page:0,size:2,totalPages:1,totalElements:1});if(path.endsWith("public-procurement-performances"))return ok({fromYear:2021,toYear:2026,items:performances(new URL(url))});if(path.endsWith("profile-data-statuses"))return dataStatuses?.()??ok({constructionCapability:"NONE",publicCertification:"NONE",publicProcurementPerformance:"NONE"});throw new Error(path)});return ()=>basicReads;}

test("company detail shows one server-decided data status next to capability and certification",async t=>{
 const responses=[ok({constructionCapability:"COLLECTING",publicCertification:"NEW_DATA_PENDING",publicProcurementPerformance:"FETCH_FAILED"}),ok({constructionCapability:"NO_DATA_THIS_YEAR",publicCertification:"NONE",publicProcurementPerformance:"NONE"})];
 profileServer(t,{dataStatuses:()=>responses.shift()});
 await mounted(t,React.createElement(Controller,{view:"detail"}));
 const badges=()=>[...document.querySelectorAll("[data-data-status]")].map(el=>{const owner=el.closest("h2")??(el.parentElement.tagName==="SPAN"?el.parentElement.parentElement:el.parentElement);return [owner.textContent.replace(el.textContent,""),el.textContent];});
 assert.deepEqual(badges(),[["25년 시공능력평가액","수집 중"],["공공 인증","새 자료 도착"]]);
 // 제안을 결정하면 회사 정보를 다시 읽고, 자료 상태도 서버 값으로 다시 맞춘다.
 await click(button("확인하기"));await click(document.querySelector('[role="dialog"] label input'));await click(button("선택한 정보 업데이트"));
 assert.deepEqual(badges(),[["25년 시공능력평가액","올해 자료 없음"]]);
 // 공공조달 공사실적은 회사 정보 관리 화면에서 뺐다. 자료 상태가 있어도 보이지 않는다.
 assert.doesNotMatch(document.body.textContent,/공공조달 공사실적/);
});

test("공공조달 실적 조회가 실패하면 영역을 유지하고 다시 조회해 실적이 없으면 감춘다",async t=>{
 let fail=true;
 profileServer(t,{performances:()=>{if(fail)throw new Error("offline");return [];}});
 await mounted(t,React.createElement(Performance));
 assert.match(document.body.textContent,/공공조달 공사실적/);assert.match(document.body.textContent,/공공조달 실적을 불러오지 못했어요/);
 fail=false;await click(button("다시 조회"));
 assert.doesNotMatch(document.body.textContent,/공공조달 공사실적/);
});

test("공공조달 실적이 있으면 영역을 보여 주고 연도를 바꿔 실적이 없어져도 다시 조회할 수 있다",async t=>{
 const row={basisYear:2025,periodType:"YEAR",periodStart:"2025-01-01",periodEnd:"2025-12-31",constructionContractCount:3,constructionContractAmountKrw:120000000,linkSystemName:"나라장터",observedAt:"2026-10-19T00:00:00Z"};
 profileServer(t,{performances:url=>[...url.searchParams.values()].includes("2010")?[]:[row]});
 await mounted(t,React.createElement(Performance));
 assert.match(document.body.textContent,/공공조달 공사실적/);assert.match(document.body.textContent,/나라장터/);
 const from=document.querySelector('form input[type="number"]');
 await act(async()=>{Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set.call(from,"2010");from.dispatchEvent(new window.Event("input",{bubbles:true}));});
 await click(button("실적 조회"));
 assert.match(document.body.textContent,/확인된 공공조달 실적이 없어요/);assert.ok(button("실적 조회"));
});

test("company detail hides data statuses for NONE and when the status read fails",async t=>{
 profileServer(t,{dataStatuses:()=>Response.json({isSuccess:false,code:"UNAVAILABLE"},{status:503})});
 await mounted(t,React.createElement(Controller,{view:"detail"}));
 assert.equal(document.querySelectorAll("[data-data-status]").length,0);
 assert.match(document.body.textContent,/25년 시공능력평가액/);assert.doesNotMatch(document.body.textContent,/일부 정보를 불러오지 못했어요/);
});

test("dashboard does not read data statuses",async t=>{
 const paths=[];profileServer(t);const read=globalThis.fetch;t.mock.method(globalThis,"fetch",async(url,init={})=>{paths.push(new URL(url).pathname);return read(url,init);});
 await mounted(t,React.createElement(Controller,{view:"dashboard"}));
 assert.ok(paths.length>0);assert.ok(!paths.some(p=>p.endsWith("profile-data-statuses")));
});

for (const view of ["dashboard", "detail"]) {
 test(`회사 정보 ${view}에서 대표면허가 없는 단일 실적의 금액과 미보유 상태를 보여 준다`, async t => {
  const profile = data();
  profile.capabilities.representativeStatus = "NONE";
  profile.capabilities.representativeAssessmentId = null;
  profile.capabilities.industries[0].assessments[0].amountKrw = 3470000000;
  profile.preference = "FROM_100_MILLION_TO_500_MILLION";
  profile.certifications.items = [
   { type: "WOMEN_OWNED", status: "NO" },
   { type: "DISABLED_OWNED", status: "YES" },
   { type: "SOCIAL_ENTERPRISE", status: "UNKNOWN" },
  ];
  await mounted(t, React.createElement(Screen, { data: profile, view }));
  const text = document.body.textContent;
  assert.match(text, /25년 시공능력평가액34\.7억 원/);
  assert.match(text, /희망 입찰공고 금액1억 원\s*~\s*5억 원/);
  assert.match(text, /대표면허미보유/);
  const cardValue = title => [...document.querySelectorAll("p")].find(el => el.previousElementSibling?.textContent === title)?.textContent;
  assert.equal(cardValue("여성기업"), "해당 없음");
  assert.equal(cardValue("장애인기업"), "해당");
  assert.equal(cardValue("사회적기업"), "미확인");
 });
}

test("한 건의 실적에서 연도와 면허 상태가 미확인이어도 저장한 금액만 표시한다", async t => {
 const profile = data();
 profile.capabilities.representativeStatus = "UNDETERMINED";
 profile.capabilities.representativeAssessmentId = null;
 Object.assign(profile.capabilities.industries[0].assessments[0], { assessmentYear: null, representativeLicense: null });
 await mounted(t, React.createElement(Screen, { data: profile }));
 assert.match(document.body.textContent, /시공능력평가액100원/);
 assert.doesNotMatch(document.body.textContent, /년 시공능력평가액/);
 assert.match(document.body.textContent, /대표면허미확인/);
});

test("실적이 여러 건이면 서버에서 지정한 대표 평가만 요약에 사용한다", async t => {
 const profile = data();
 const entries = profile.capabilities.industries[0].assessments;
 entries.push({ ...entries[0], assessmentId: "b", amountKrw: "200", representativeLicense: true });
 profile.capabilities.representativeAssessmentId = "b";
 const root = await mounted(t, React.createElement(Screen, { data: profile }));
 assert.match(document.body.textContent, /25년 시공능력평가액200원/);
 assert.match(document.body.textContent, /대표면허보유/);
 entries[1].representativeLicense = false;
 profile.capabilities.representativeStatus = "NONE";
 profile.capabilities.representativeAssessmentId = null;
 await act(async () => root.render(React.createElement(Screen, { data: profile })));
 assert.match(document.body.textContent, /시공능력평가액대표 평가 미선택/);
 assert.match(document.body.textContent, /대표면허미확인/);
});

for (const [name, verificationStatus, years, deniedPermission, expected, now = "2026-12-31T23:59:59.999+09:00"] of [
  ["서울 기준 연말까지 올해 실적은 갱신을 안내하지 않는다", "VERIFIED", [2026]],
  ["서울 기준 1월 1일 0시부터 지난해 실적 갱신을 안내한다", "VERIFIED", [2026], null, "refresh", "2027-01-01T00:00:00+09:00"],
  ["7월에도 모든 업종의 실적이 이전 연도라면 갱신을 안내한다", "VERIFIED", [2024, 2025], null, "refresh", "2026-07-31T23:59:59.999+09:00"],
  ["미인증 회사에는 이전 연도 실적이 있어도 서류 첨부를 안내한다", "UNVERIFIED", [2025], null, "verify"],
  ["서류 관리 권한이 없는 미인증 회사에는 이전 실적이 있어도 둘 다 안내하지 않는다", "UNVERIFIED", [2025], "COMPANY_VERIFICATION_DOCUMENT_MANAGE"],
  ["갱신 권한이 없는 미인증 회사에는 서류 첨부를 안내한다", "UNVERIFIED", [2025], "COMPANY_INFORMATION_REFRESH_REQUEST", "verify"],
  ["실적이 없는 미인증 회사에는 서류 첨부를 안내한다", "UNVERIFIED", [], null, "verify"],
  ["회사 정보 조회 권한이 없으면 둘 다 안내하지 않는다", "UNVERIFIED", [2025], "COMPANY_INFORMATION_VIEW"],
  ["다른 업종에 올해 실적이 있으면 갱신을 안내하지 않는다", "VERIFIED", [2025, 2026]],
  ["평가연도를 모르면 갱신을 안내하지 않는다", "VERIFIED", [2025, null]],
  ["실적이 없으면 갱신을 안내하지 않는다", "VERIFIED", []],
  ["서류 관리 권한이 없으면 첨부를 안내하지 않는다", "UNVERIFIED", [2026], "COMPANY_VERIFICATION_DOCUMENT_MANAGE"],
  ["갱신 권한이 없으면 갱신을 안내하지 않는다", "VERIFIED", [2025], "COMPANY_INFORMATION_REFRESH_REQUEST"],
]) {
  test(`마이페이지에서 ${name}`, async t => {
    t.mock.timers.enable({apis: ["Date"], now: Date.parse(now)});
    t.mock.method(globalThis.__companySession, "hasPermission", permission => permission !== deniedPermission);
    const profile = capabilities();
    const [industry] = profile.industries;
    profile.industries = years.map((year, index) => ({
      ...industry, industryId: 8 + index,
      assessments: [{...industry.assessments[0], assessmentId: index ? "b" : "a", assessmentYear: year}],
    }));
    profileServer(t);
    const read = globalThis.fetch;
    t.mock.method(globalThis, "fetch", async (url, init) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/companies/77")) return ok({...basic(), verificationStatus});
      if (path.endsWith("construction-capability-assessments")) return ok(profile);
      return read(url, init);
    });
    await mounted(t, React.createElement(Controller, {view: "dashboard"}));
    assert.match(document.body.textContent, /테스트 회사 사장님/);
    const banners = [...document.querySelectorAll("a")].filter(link => /첨부하러가기|최신 정보 불러오기/.test(link.textContent));
    if (!expected) return assert.equal(banners.length, 0);
    assert.equal(banners.length, 1);
    assert.equal(banners[0].pathname, expected === "verify" ? "/my/documents" : "/my/company");
    assert.match(banners[0].textContent, expected === "verify" ? /사업자등록증명서를 첨부하여 인증받으면/ : /해가 바뀌어 새로워진 우리 회사 정보를 가장 최신 정보로 업데이트해 보세요!/);
  });
}

test("capability proposals disclose year and representative-license changes even when the amount is unchanged",async t=>{
 const profile=data(),p=proposal(1);
 p.items=[
  {...p.items[0],itemId:"year",target:{assessmentSubjectName:"연도만 변경"},beforeValue:{amountKrw:"100",assessmentYear:2025,representativeLicense:false},afterValue:{amountKrw:"100",assessmentYear:2026,representativeLicense:false}},
  {...p.items[0],itemId:"license",target:{assessmentSubjectName:"면허만 변경"},beforeValue:{amountKrw:"99999999999999999999",assessmentYear:null,representativeLicense:null},afterValue:{amountKrw:"99999999999999999999",assessmentYear:2026,representativeLicense:true}},
 ];profile.proposals=[p];const decisions=[];
 await mounted(t,React.createElement(Screen,{data:profile,view:"detail",updatesOpen:true,onDecide:async(...args)=>decisions.push(args)}));
 const labels=[...document.querySelectorAll('[role="dialog"] label')];
 assert.deepEqual(labels.map(label=>label.textContent),["연도만 변경평가연도2025년2026년","면허만 변경평가연도미확인2026년대표면허미확인보유"]);
 await click(labels[0].querySelector('input'));await click(labels[1].querySelector('input'));await click(button("선택한 정보 업데이트"));
 assert.deepEqual(decisions.map(([,ids,decision])=>({ids,decision})),[{ids:["year","license"],decision:"ACCEPT"}]);
});

test("새 업종 제안은 업종 이름 아래에 평가액과 대표면허를 한 줄씩 보여 주고 한 번에 선택한다",async t=>{
 const profile=data(),p=proposal(1);
 const added=(itemId,name,afterValue)=>({...p.items[0],itemId,target:{assessmentSubjectName:name},beforeValue:null,afterValue});
 p.items=[
  added("no-year","포장공사",{amountKrw:"898086000",assessmentYear:null,representativeLicense:false}),
  added("year","토공사",{amountKrw:"500000000",assessmentYear:2026,representativeLicense:null}),
 ];profile.proposals=[p];const decisions=[];
 await mounted(t,React.createElement(Screen,{data:profile,view:"detail",updatesOpen:true,onDecide:async(...args)=>decisions.push(args)}));
 const labels=[...document.querySelectorAll('[role="dialog"] label')];
 assert.deepEqual(labels.map(label=>label.textContent),["포장공사시공능력평가액정보 없음8.98억원대표면허정보 없음미보유","토공사26년 시공능력평가액정보 없음5억원"]);
 await click(labels[0].querySelector("input"));await click(button("선택한 정보 업데이트"));
 assert.deepEqual(decisions.map(([,ids])=>ids),[["no-year"]]);
});

test("대표면허나 평가연도가 빠진 값과 null은 같은 값으로 보고 팝업에 평가액만 보여 준다",async t=>{
 const profile=data(),p=proposal(1);
 const item={...p.items[0],canSelectCapabilityFields:true};
 p.items=[
  {...item,itemId:"license",target:{assessmentSubjectName:"포장공사"},beforeValue:{amountKrw:"500000000",assessmentYear:2025},afterValue:{amountKrw:"432000000",assessmentYear:2025,representativeLicense:null}},
  {...item,itemId:"year",target:{assessmentSubjectName:"토공사"},beforeValue:{amountKrw:"500000000",representativeLicense:false},afterValue:{amountKrw:"432000000",assessmentYear:null,representativeLicense:false}},
 ];profile.proposals=[p];
 await mounted(t,React.createElement(Screen,{data:profile,view:"detail",updatesOpen:true,onDecide:async()=>{}}));
 assert.deepEqual([...document.querySelectorAll('[role="dialog"] label')].map(label=>label.textContent),["포장공사25년 시공능력평가액5억원4.32억원","토공사시공능력평가액5억원4.32억원"]);
});

async function inputValue(input,value){await act(async()=>{Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set.call(input,value);input.dispatchEvent(new window.Event("input",{bubbles:true}));});}
function recordReplacements(t){globalThis.__companyReplacements=[];t.after(()=>{delete globalThis.__companyReplacements;window.history.replaceState(null,"","/my/company");});return globalThis.__companyReplacements;}

test("company save waits for the last write before returning to detail and preserves fixture navigation",async t=>{
 const routes=recordReplacements(t);
 const requests=[];let finish;profileServer(t,{contact:body=>{requests.push({kind:"contact",body});return ok({telephoneNumber:body.telephoneNumber});}});
 const read=globalThis.fetch;t.mock.method(globalThis,"fetch",async(url,init={})=>{if(new URL(url).pathname.endsWith("/construction-capability-assessments/a")){requests.push({kind:"capability",body:JSON.parse(init.body)});return await new Promise(resolve=>{finish=resolve});}return read(url,init);});
 await mounted(t,React.createElement(Controller,{view:"edit"}));
 await inputValue(document.querySelector('input[type="tel"]'),"051-999-0000");await inputValue(document.querySelector('input[aria-label="시공능력평가액"]'),"200");
 await click(button("저장하기"));assert.deepEqual(routes,[]);assert.equal(requests.length,2);
 assert.equal(requests[1].body.expectedVersion,1);
 window.history.replaceState(null,"","/preview/live/my/company/edit?state=company");
 await act(async()=>finish(ok({...capabilities().industries[0].assessments[0],amountKrw:"200",version:2})));await settle();
 assert.deepEqual(routes,["/preview/live/my/company?state=company"]);
});

test("partial company save keeps the editor and retries only the failed write before returning",async t=>{
 const routes=recordReplacements(t),writes=[];let failed=true;
 profileServer(t,{contact:body=>{writes.push("contact");return ok({telephoneNumber:body.telephoneNumber});}});
 const read=globalThis.fetch;t.mock.method(globalThis,"fetch",async(url,init={})=>{if(new URL(url).pathname.endsWith("/construction-capability-assessments/a")){writes.push("capability");return failed?Response.json({isSuccess:false,code:"UNAVAILABLE"},{status:503}):ok({...capabilities().industries[0].assessments[0],amountKrw:"200",version:2});}return read(url,init);});
 await mounted(t,React.createElement(Controller,{view:"edit"}));await inputValue(document.querySelector('input[type="tel"]'),"051-999-0000");await inputValue(document.querySelector('input[aria-label="시공능력평가액"]'),"200");
 await click(button("저장하기"));assert.deepEqual(routes,[]);assert.match(document.body.textContent,/1개 항목은 저장/);assert.equal(document.querySelector('input[type="tel"]').value,"051-999-0000");assert.equal(document.querySelector('input[aria-label="시공능력평가액"]').value,"200");
 failed=false;await click(button("저장하기"));assert.deepEqual(writes,["contact","capability","capability"]);assert.deepEqual(routes,["/my/company"]);
});

function overrideProfileRequests(t, respond) {
  const read = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    const { pathname, searchParams } = new URL(url);
    return (await respond(pathname, init, searchParams)) ?? read(url, init);
  });
}

const amount = () => document.querySelector('input[aria-label="시공능력평가액"]');
async function finishRequest(request, response) {
  await act(async () => request.resolve(response));
  await settle();
}
async function clickButtons(...labels) {
  for (const label of labels) await click(button(label));
}
test("실시간 미리보기의 직접 편집은 실제 편집과 같은 경로 표시와 입력 폼을 사용한다", async t => {
  profileServer(t);
  const { LiveCompanyFixtureView } = await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/company-view.tsx");
  await mounted(t, React.createElement(LiveCompanyFixtureView, { screen: "/my/company/edit", scenario: "" }));
  assert.equal(document.querySelector('nav[aria-label="현재 위치"]').textContent, "마이페이지회사 정보 관리");
  assert.equal(amount().value, "100");
});
test("재조회하면 기업 유형과 희망 금액을 반영하고 새 실적은 서버 금액, 기존 실적은 입력값을 유지한다", async t => {
  let saved;
  const edit = profile => React.createElement(Screen, { data: profile, view: "edit", onSave: async draft => { saved = draft; } });
  const root = await mounted(t, edit({ ...data(), capabilities: null, certifications: null }));
  const next = { ...data(), certifications: { items: [{ type: "WOMEN_OWNED", status: "YES" }] }, preference: "ANY" };
  await act(async () => root.render(edit(next)));
  for (const label of ["여성기업", "상관없어요"]) assert.equal(button(label).getAttribute("aria-pressed"), "true");
  assert.equal(amount().value, "100");
  assert.equal(button("저장하기").disabled, true);
  await inputValue(amount(), "200");
  const items = next.capabilities.industries[0].assessments;
  items.push({ ...items[0], assessmentId: "b", assessmentSubjectName: "두 번째", amountKrw: "300" });
  await act(async () => root.render(edit(next)));
  assert.equal(document.querySelector('input[aria-label="지붕판금 · 기본 실적 시공능력평가액"]').value, "200");
  const second = document.querySelector('input[aria-label="지붕판금 · 두 번째 시공능력평가액"]');
  assert.equal(second.value, "300");
  await inputValue(second, "42000");
  await click(button("저장하기"));
  assert.deepEqual([saved.assessments.a.amountKrw, saved.assessments.b.amountKrw], ["200", "42000"]);
  await click(button("여성기업"));
  await act(async () => root.render(edit({ ...next, basic: { ...next.basic, companyId: 78 }, certifications: null })));
  assert.doesNotMatch(document.body.textContent, /여성기업/);
});

async function saveAmount(value, ...choices) {
  await inputValue(amount(), value);
  await clickButtons(...choices, "저장하기");
}
const addressInput = () => document.querySelector('input[aria-label="기본 주소"]');
async function editorWithSessionRefresh(t, respond, telephoneNumber = basic().telephoneNumber) {
  const initialSession = globalThis.__companySession;
  t.after(() => { globalThis.__companySession = initialSession; });
  const writes = [], latest = capabilities(), profile = { ...basic(), telephoneNumber, openingDate: "2019-03-01" };
  profile.primaryIndustries = [{ code: "1440", name: "토공" }, profile.primaryIndustry];
  profileServer(t);
  overrideProfileRequests(t, (path, init) => {
    const endpoint = path.split("/").at(-1), body = init.body && JSON.parse(init.body);
    if (body) writes.push([init.method, endpoint, body]);
    if (endpoint === "77") return ok(profile);
    const result = respond?.(endpoint, body);
    if (result) return result;
    if (endpoint === "basic-information") return ok({ ...profile, address: body.address, telephoneNumber: "051-777-8888" });
    if (endpoint === "a") return body.expectedVersion === 2 ? ok({ ...body, assessmentId: "a", version: 3 })
      : Response.json({ isSuccess: false }, { status: 409 });
    if (endpoint === "construction-capability-assessments") return ok(latest);
  });
  const editor = () => React.createElement(Controller, { view: "edit" }), root = await mounted(t, editor());
  const refresh = async () => {
    profile.address.baseAddress = "부산광역시 수영구";
    Object.assign(latest.industries[0].assessments[0], { amountKrw: "200", version: 2 });
    globalThis.__companySession = { ...initialSession, accessToken: "renewed-test-session" };
    await act(async () => root.render(editor()));
    await settle();
  };
  return { writes, refresh, profile };
}
test("기업 유형과 실적이 차례로 실패하면 편집을 보존하고 모두 복구한 뒤 최신 주소로 저장한다", async t => {
  const routes = recordReplacements(t), pending = Promise.withResolvers();
  let reads = 0, assessmentReads = 0;
  const { refresh, writes } = await editorWithSessionRefresh(t, endpoint => {
    if (endpoint === "construction-capability-assessments" && ++assessmentReads === 3) return pending.promise;
    if (endpoint === "public-certifications") {
      if (++reads === 2) return Response.json({ isSuccess: false }, { status: 503 });
      return ok({ items: ["WOMEN_OWNED", "SOCIAL_ENTERPRISE"].map(type => ({ type, version: reads, status: "YES" })) });
    }
    if (endpoint === "WOMEN_OWNED") return ok({ type: endpoint, version: 5, status: "NO" });
  });
  await clickButtons("토공 대표 업종으로 지정", "여성기업");
  await refresh();
  assert.match(document.body.textContent, /일부 정보를 불러오지 못/);
  assert.deepEqual(["여성기업", "해당 없어요", "사회적기업"].map(name => button(name).getAttribute("aria-pressed")), ["false", "false", "true"]);
  assert.equal(button("저장하기").disabled, true);
  assert.ok(button("다시 불러오기").closest("footer"), "안내와 같은 고정 바 안에서 바로 누를 수 있어야 한다");
  await inputValue(amount(), "177");
  await clickButtons("저장하기", "다시 불러오기");
  assert.equal(button("불러오는 중…").disabled && button("저장하기").disabled, true);
  await finishRequest(pending, Response.json({ isSuccess: false }, { status: 503 }));
  assert.equal(button("저장하기").disabled, true);
  await click(button("저장하기"));
  assert.deepEqual({ routes, writes }, { routes: [], writes: [] });
  await click(button("다시 불러오기"));
  assert.deepEqual([addressInput().value, amount().value], ["부산광역시 수영구", "177"]);
  await click(button("저장하기"));
  assert.deepEqual(writes.map(([, key]) => key), ["basic-information", "a", "WOMEN_OWNED"]);
  assert.deepEqual([writes[0][2].address.baseAddress, writes[0][2].primaryIndustryCode], ["부산광역시 수영구", "1440"]);
  assert.equal(writes[1][2].amountKrw, "177");
  assert.deepEqual(writes[2], ["PATCH", "WOMEN_OWNED", { value: false, expectedVersion: 4 }]);
  assert.deepEqual(routes, ["/my/company"]);
});
for (const suffix of [null, "", " "]) {
  test(`세션 갱신 후 연락처만 저장할 때 ${suffix === null ? "건드리지 않은" : suffix ? "공백을 남기고 되돌린" : "되돌린"} 평가액과 주소는 최신 값을 유지한다`, async t => {
    const { refresh, writes } = await editorWithSessionRefresh(t);
    if (suffix !== null) {
      for (const value of ["123", "100"]) await inputValue(amount(), value);
      for (const value of ["수정", basic().address.baseAddress + suffix]) await inputValue(addressInput(), value);
      assert.equal(addressInput().value, basic().address.baseAddress + suffix);
    }
    await inputValue(document.querySelector('input[type="tel"]'), "042-000-0101");
    await refresh();
    assert.equal(addressInput().value, "부산광역시 수영구");
    assert.equal(document.querySelector('[aria-label="보유 업종"] button').getAttribute("aria-label"), "지붕판금 대표 업종으로 지정");
    await click(button("저장하기"));
    assert.deepEqual(writes, [["PATCH", "contact-information", { telephoneNumber: "042-000-0101" }]]);
    assert.equal(amount().value, "200");
  });
}
test("기업 유형 조회 실패 중에도 평가액 충돌 후 다시 불러오면 최신 금액과 버전으로 편집을 시작한다", async t => {
  let reads = 0;
  const { refresh, writes } = await editorWithSessionRefresh(t, endpoint => {
    if (endpoint === "public-certifications" && ++reads <= 2) return Response.json({ isSuccess: false }, { status: 503 });
  });
  await inputValue(amount(), "125");
  await refresh();
  assert.equal(amount().value, "125");
  await saveAmount("130");
  assert.match(document.body.textContent, /다른 사용자가 변경/);
  assert.equal(amount().value, "130");
  await click(button("다시 불러오기"));
  assert.equal(amount().value, "200");
  await saveAmount("210");
  assert.deepEqual(writes.map(([, , c]) => [c.amountKrw, c.expectedVersion]), [["130", 1], ["210", 2]]);
});
const failedResponse = (status = 503) => Response.json({ isSuccess: false }, { status });
test("전화번호 삭제 응답이 끊겨도 재조회에서 삭제를 확인하면 평가액 저장 시 다른 창의 새 번호를 지우지 않는다", async t => {
  const { writes, profile, refresh } = await editorWithSessionRefresh(t, (endpoint, body) => {
    if (endpoint === "profile-change-proposals") return failedResponse();
    if (endpoint === "contact-information") {
      profile.telephoneNumber = body.telephoneNumber;
      throw new Error("응답 끊김");
    }
  });
  const phone = document.querySelector('input[type="tel"]');
  await inputValue(phone, " ");
  await clickButtons("저장하기", "다시 불러오기");
  assert.deepEqual(writes, [["PATCH", "contact-information", { telephoneNumber: null }]]);
  assert.equal(button("저장하기").disabled, true);
  profile.telephoneNumber = "051-555-7777";
  await refresh();
  await saveAmount("220");
  assert.deepEqual(writes.map(([, key]) => key), ["contact-information", "a"]);
  assert.equal(phone.value, "051-555-7777");
});
test("주소 저장 응답이 끊기면 재조회에서 일치한 주소·전화번호·기업 유형·희망 금액을 빼고 남은 변경만 저장한다", async t => {
  let version = 1;
  const { writes, profile } = await editorWithSessionRefresh(t, (endpoint, body) => {
    if (endpoint === "profile-change-proposals") return failedResponse();
    if (endpoint === "basic-information" && version === 1) {
      profile.address = { ...body.address };
      throw new Error("응답 끊김");
    }
    if (endpoint === "public-certifications") return ok({ items: [
      { type: "WOMEN_OWNED", status: version === 2 ? "YES" : "NO", version },
      { type: "SOCIAL_ENTERPRISE", status: "NO", version },
    ] });
    if (endpoint === "bid-notice-preferences") return ok({ preferredBidNoticeAmountRange: version === 2 ? "ANY" : "AT_LEAST_5_BILLION" });
    if (["WOMEN_OWNED", "SOCIAL_ENTERPRISE"].includes(endpoint)) return ok({ type: endpoint, status: "YES", version: version + 1 });
  });
  await inputValue(addressInput(), "부산광역시 서구 ");
  await inputValue(document.querySelector('input[type="tel"]'), "051-222-3333 ");
  await clickButtons("여성기업", "사회적기업", "상관없어요", "저장하기");
  assert.match(document.body.textContent, /저장하지 못/);
  version = 2;
  profile.telephoneNumber = "051-222-3333";
  await clickButtons("토공 대표 업종으로 지정", "다시 불러오기");
  version = 3;
  profile.address.baseAddress = "부산광역시 수영구";
  profile.telephoneNumber = "051-777-8888";
  await clickButtons("다시 불러오기", "저장하기");
  assert.deepEqual(writes.map(([, key, body]) => key === "basic-information"
    ? [key, body.address.baseAddress, body.primaryIndustryCode] : [key, body]), [
    ["basic-information", "부산광역시 서구", "4991"],
    ["basic-information", "부산광역시 수영구", "1440"],
    ["SOCIAL_ENTERPRISE", { value: true, expectedVersion: 3 }],
  ]);
});
test("업종 추가 응답이 끊겨도 정렬된 목록을 확인하면 전화번호 저장 시 다른 창의 추가 업종과 대표 업종을 유지한다", async t => {
  const added = { code: "1300", name: "포장" };
  const { writes, profile } = await editorWithSessionRefresh(t, endpoint => {
    if (endpoint === "profile-change-proposals") return failedResponse();
    if (endpoint === "industries") return ok({ items: [{ ...added, industryId: 10 }], totalCount: 1 });
    if (endpoint === "basic-information") {
      profile.primaryIndustries.unshift(added);
      throw new Error("응답 끊김");
    }
  });
  await inputValue(document.querySelector('input[aria-label="주력업종 검색"]'), "포장");
  await clickButtons("검색", "포장 추가", "저장하기", "다시 불러오기");
  assert.deepEqual(writes[0][2].industryCodes, ["1440", "4991", "1300"]);
  const confirmed = button("저장하기").disabled;
  profile.primaryIndustry = { code: "1440", name: "토공" };
  profile.primaryIndustries.unshift({ code: "1200", name: "조경" });
  await click(button("다시 불러오기"));
  await inputValue(document.querySelector('input[type="tel"]'), "051-888-1111");
  await click(button("저장하기"));
  assert.deepEqual(writes.map(([, key]) => key), ["basic-information", "contact-information"]);
  assert.equal(confirmed, true);
  assert.equal(button("토공 대표 업종으로 지정").getAttribute("aria-pressed"), "true");
  assert.equal(button("조경 대표 업종으로 지정").getAttribute("aria-pressed"), "false");
});
test("앞의 0을 뺀 평가액이 조회되면 해당 실적만 편집을 마치고 대표 면허가 다른 실적은 처음 버전을 유지한다", async t => {
  const latest = capabilities(), items = latest.industries[0].assessments;
  items.push({ ...items[0], assessmentId: "b", assessmentSubjectName: "두 번째" });
  const { writes } = await editorWithSessionRefresh(t, (endpoint, body) => {
    if (endpoint === "profile-change-proposals") return failedResponse();
    if (endpoint === "construction-capability-assessments") return ok(latest);
    if (endpoint === "a") {
      Object.assign(items[0], { amountKrw: BigInt(body.amountKrw).toString(), version: 2 });
      throw new Error("응답 끊김");
    }
    if (endpoint === "b") return failedResponse(409);
  });
  const first = document.querySelector('input[aria-label="지붕판금 · 기본 실적 시공능력평가액"]');
  await inputValue(first, "0100");
  assert.equal(first.value, "0100");
  await inputValue(first, "0230");
  await inputValue(document.querySelector('input[aria-label="지붕판금 · 두 번째 시공능력평가액"]'), "300");
  await click(button("저장하기"));
  Object.assign(items[1], { amountKrw: "300", representativeLicense: true, version: 2 });
  await click(button("다시 불러오기"));
  Object.assign(items[0], { amountKrw: "260", version: 3 });
  await clickButtons("다시 불러오기", "저장하기");
  assert.deepEqual(writes.map(([, key, body]) => [key, body.amountKrw, body.expectedVersion]), [["a", "0230", 1], ["b", "300", 1]]);
  assert.equal(first.value, "260");
});
for (const [contact, number, patch, original] of [
  ["저장한", "051-999-0000", true],
  ["공백을 남기고 지운", " ", true],
  ["되돌린", basic().telephoneNumber, false],
  ["끝에 공백을 남기고 되돌린", basic().telephoneNumber + " ", false],
  ["빈 번호에 공백만 입력한", " ", false, null],
  ["주소 저장 응답과 일치한", "051-777-8888", false],
  ["공백을 빼면 주소 저장 응답과 일치한", "051-777-8888 ", false],
]) {
  test(`실적 저장 재시도 시 ${contact} 연락처와 저장한 주소가 다른 창의 변경을 덮지 않는다`, async t => {
    let attempts = 0;
    const { writes, profile } = await editorWithSessionRefresh(t, (endpoint, body) => {
      if (endpoint === "contact-information") return ok(body);
      if (endpoint === "a" && ++attempts > 1) return ok({ ...body, assessmentId: "a", version: 2 });
      if (["profile-change-proposals", "a"].includes(endpoint)) return failedResponse();
    }, original);
    const phone = document.querySelector('input[type="tel"]');
    await inputValue(phone, "051-123-4567");
    await inputValue(phone, number);
    assert.equal(phone.value, number);
    const unchanged = button("저장하기").disabled;
    await inputValue(addressInput(), "부산광역시 서구");
    await saveAmount("170");
    assert.deepEqual(writes.filter(([, key]) => key === "contact-information"), patch ? [["PATCH", "contact-information", { telephoneNumber: number.trim() || null }]] : []);
    assert.equal(unchanged, number.trim() === (profile.telephoneNumber ?? ""));
    assert.match(document.body.textContent, patch ? /2개 항목은 저장/ : /1개 항목은 저장/);
    assert.equal(phone.value, patch ? number.trim() : "051-777-8888");
    Object.assign(profile, { address: { ...profile.address, baseAddress: "부산광역시 수영구" }, telephoneNumber: "051-222-3333" });
    await click(button("다시 불러오기"));
    assert.deepEqual([addressInput().value, phone.value, amount().value], ["부산광역시 수영구", "051-222-3333", "170"]);
    await click(button("저장하기"));
    assert.deepEqual(writes.map(([, key]) => key), ["basic-information", ...(patch ? ["contact-information"] : []), "a", "a"]);
  });
}
test("기업 유형 일부만 저장하면 재조회 뒤 다른 창이 바꾼 여성기업을 유지하고 실패한 사회적기업만 다시 저장한다", async t => {
  let version = 1;
  const { writes } = await editorWithSessionRefresh(t, endpoint => {
    if (endpoint === "public-certifications") return ok({ items: ["WOMEN_OWNED", "SOCIAL_ENTERPRISE"].map(type => ({ type, version, status: "NO" })) });
    if (endpoint === "profile-change-proposals" || (endpoint === "SOCIAL_ENTERPRISE" && version === 1)) return failedResponse();
    if (["WOMEN_OWNED", "SOCIAL_ENTERPRISE"].includes(endpoint)) return ok({ type: endpoint, version: version + 1, status: "YES" });
  });
  await clickButtons("여성기업", "사회적기업", "저장하기");
  assert.match(document.body.textContent, /1개 항목은 저장/);
  version = 3;
  await clickButtons("다시 불러오기", "저장하기");
  assert.deepEqual(writes.map(([, type, body]) => [type, body.expectedVersion, body.value]), [
    ["WOMEN_OWNED", 1, true], ["SOCIAL_ENTERPRISE", 1, true], ["SOCIAL_ENTERPRISE", 3, true],
  ]);
});
test("기업 유형과 희망 금액 선택을 되돌리면 기업 유형 조회 실패 중에도 다른 항목을 저장한다", async t => {
  let reloaded = false;
  const { refresh, writes } = await editorWithSessionRefresh(t, endpoint => {
    if (endpoint === "public-certifications") return reloaded ? failedResponse() : ok({ items: [{ type: "WOMEN_OWNED", status: "NO", version: 1 }] });
    if (endpoint === "bid-notice-preferences") return ok({ preferredBidNoticeAmountRange: reloaded ? "BELOW_100_MILLION" : "ANY" });
  });
  await clickButtons("여성기업", "해당 없어요", "50억 원 이상", "상관없어요");
  reloaded = true;
  await refresh();
  await saveAmount("220");
  assert.deepEqual(writes.map(([, key]) => key), ["a"]);
  assert.equal(button("~ 1억 원 미만").getAttribute("aria-pressed"), "true");
});
test("실적 저장 뒤 기업 유형 저장만 실패하면 실적을 다시 수정할 때 응답 금액과 버전을 기준으로 한다", async t => {
  const routes = recordReplacements(t), pending = Promise.withResolvers();
  let reads = 0, certifications = 0;
  const { writes } = await editorWithSessionRefresh(t, (endpoint, body) => {
    if (endpoint === "profile-change-proposals" && ++reads) return Response.json({ isSuccess: false }, { status: 503 });
    if (endpoint === "a") return pending.promise.then(() => ok({ ...body, amountKrw: String(Number(body.amountKrw)), assessmentId: "a", version: body.expectedVersion + 1 }));
    if (endpoint === "public-certifications") return ok({ items: [{ type: "WOMEN_OWNED", version: 1, status: "NO" }] });
    if (endpoint === "WOMEN_OWNED") return ++certifications === 1 ? Response.json({ isSuccess: false }, { status: 503 }) : ok({ type: endpoint, version: 2, status: "YES" });
  });
  await saveAmount("0200", "여성기업");
  assert.equal(button("다시 불러오기").disabled, true);
  await click(button("다시 불러오기"));
  assert.equal(reads, 1);
  await finishRequest(pending);
  assert.equal(button("다시 불러오기").disabled, false);
  assert.match(document.body.textContent, /1개 항목은 저장.*나머지 변경사항을 저장하지 못/);
  assert.equal(amount().value, "200");
  await saveAmount("300");
  assert.deepEqual(writes.filter(([, key]) => key === "a").map(([, , c]) => [c.expectedVersion, c.amountKrw]), [[1, "0200"], [2, "300"]]);
  assert.deepEqual({ certifications, routes }, { certifications: 2, routes: ["/my/company"] });
});
test("삭제된 실적과 같은 번호의 항목이 다시 조회돼도 예전 입력이 살아나지 않는다", async t => {
  const editor = profile => React.createElement(Screen, { data: profile, view: "edit", onSave: async () => {} });
  const root = await mounted(t, editor(data()));
  await inputValue(amount(), "156");
  const empty = data();
  empty.capabilities.industries = [];
  await act(async () => root.render(editor(empty)));
  await click(button("+1억"));
  const next = data();
  Object.assign(next.capabilities.industries[0].assessments[0], { amountKrw: "300", version: 2 });
  await act(async () => root.render(editor(next)));
  assert.equal(amount().value, "300");
  assert.equal(button("저장하기").disabled, true);
  await act(async () => root.render(editor(empty)));
  assert.equal(amount().value, "");
});
test("직접 편집은 대표 면허와 기업 유형을 개별 저장하고 모름을 골라도 기존 평가액을 덮어쓰지 않는다", async t => {
  const profile = data();
  profile.basic.primaryIndustries = [{ code: "1440", name: "토공" }, profile.basic.primaryIndustry];
  profile.certifications = { items: ["WOMEN_OWNED", "DISABLED_OWNED", "SOCIAL_ENTERPRISE"].map(type => ({ type, version: 1, status: "NO" })) };
  let saved;
  await mounted(t, React.createElement(Screen, { data: profile, view: "edit", onSave: async draft => { saved = draft; } }));
  assert.equal(document.querySelector('[aria-label="보유 업종"] button').getAttribute("aria-label"), "지붕판금 대표 업종으로 지정");
  assert.equal(button("저장하기").disabled, true);
  await click(button("토공 대표 업종으로 지정"));
  assert.equal(document.querySelector('[aria-label="보유 업종"] button').getAttribute("aria-label"), "지붕판금 대표 업종으로 지정");
  assert.equal(button("토공 대표 업종으로 지정").getAttribute("aria-pressed"), "true");
  await clickButtons("+1천 만원", "+1억", "+10억");
  assert.equal(amount().value, "1110000100");
  await clickButtons("잘 모르겠어요!", "네, 있어요", "여성기업", "사회적기업");
  assert.equal(button("해당 없어요").getAttribute("aria-pressed"), "false");
  await click(button("저장하기"));
  assert.deepEqual(saved.basicInformation.industries.map(item => item.code), ["1440", "4991"]);
  assert.deepEqual(saved.assessments.a, { amountKrw: "100", representativeLicense: true, assessmentYear: 2025 });
  assert.deepEqual(saved.certifications, { WOMEN_OWNED: true, DISABLED_OWNED: false, SOCIAL_ENTERPRISE: true });
  await clickButtons("해당 없어요", "저장하기");
  assert.deepEqual(saved.certifications, { WOMEN_OWNED: false, DISABLED_OWNED: false, SOCIAL_ENTERPRISE: false });
});
function firstAssessmentServer(t, respond, code = "4991") {
  profileServer(t);
  const writes = [];
  overrideProfileRequests(t, (pathname, init, searchParams) => {
    if (pathname === "/api/v1/industries" && searchParams.get("keyword") === "지붕판금") {
      return ok({ items: [{ industryId: 11, code: "4990", name: "지붕판금공사" }, { industryId: 12, code, name: "지붕판금" }], totalCount: 2 });
    }
    if (pathname.endsWith("/construction-capability-assessments")) {
      if (init.method !== "POST") return ok({ ...capabilities(), industries: [], representativeStatus: "NONE", representativeAssessmentId: null });
      writes.push(JSON.parse(init.body));
      return respond();
    }
  });
  return writes;
}
for (const [code, matches] of [["4991", true], ["4992", false]]) {
  test(`첫 실적은 검색 결과에 주력업종 코드가 ${matches ? "일치하면 해당 업종만 등록한다" : "없으면 등록하지 않는다"}`, async t => {
    const routes = recordReplacements(t), writes = firstAssessmentServer(t, () => ok({ assessmentId: "첫실적", version: 1 }), code);
    await mounted(t, React.createElement(Controller, { view: "edit" }));
    await clickButtons("+1억", "아니요, 없어요", "저장하기");
    assert.deepEqual(writes, matches ? [{ amountKrw: "100000000", representativeLicense: false, industryId: 12, assessmentYear: null, assessmentSubjectName: "지붕판금" }] : []);
    assert.deepEqual(routes, matches ? ["/my/company"] : []);
    if (!matches) assert.match(document.body.textContent, /주력업종을 확인/);
  });
}
test("첫 실적 등록만 실패하면 재조회 뒤 다른 창이 바꾼 희망 금액을 유지하고 실적만 다시 등록한다", async t => {
  const preferences = [];
  const posts = firstAssessmentServer(t, () => posts.length === 1 ? failedResponse(400) : ok({ assessmentId: "첫실적", version: 1 }));
  overrideProfileRequests(t, (path, init) => {
    if (path.endsWith("/profile-change-proposals")) return failedResponse();
    if (!path.endsWith("/bid-notice-preferences")) return;
    if (init.body) preferences.push(JSON.parse(init.body));
    return ok({ preferredBidNoticeAmountRange: init.body ? "ANY" : "BELOW_100_MILLION" });
  });
  await mounted(t, React.createElement(Controller, { view: "edit" }));
  await clickButtons("+1억", "상관없어요", "저장하기");
  assert.match(document.body.textContent, /1개 항목은 저장/);
  await clickButtons("다시 불러오기", "저장하기");
  assert.deepEqual(posts.map(body => body.amountKrw), ["100000000", "100000000"]);
  assert.deepEqual(preferences, [{ preferredBidNoticeAmountRange: "ANY" }]);
});
test("첫 실적 응답이 끊기면 중복 등록을 막고 재조회 후 변경 제안만 실패해도 연락처를 저장한다", async t => {
  const routes = recordReplacements(t);
  const posts = firstAssessmentServer(t, () => { throw new Error("응답 끊김"); });
  let contacts = 0;
  overrideProfileRequests(t, (path, init) => {
    if (posts.length && path.endsWith("/profile-change-proposals")) return Response.json({ isSuccess: false }, { status: 503 });
    if (posts.length && path.endsWith("/construction-capability-assessments") && init.method !== "POST") return ok(capabilities());
    if (path.endsWith("/contact-information")) contacts++;
  });
  await mounted(t, React.createElement(Controller, { view: "edit" }));
  await clickButtons("+1억", "저장하기", "저장하기");
  assert.match(document.body.textContent, /추가 결과를 확인하지 못/);
  assert.deepEqual(routes, []);
  await click(button("다시 불러오기"));
  assert.match(document.body.textContent, /일부 정보를 불러오지 못/);
  await inputValue(document.querySelector('input[type="tel"]'), "042-123-1234");
  await click(button("저장하기"));
  assert.deepEqual({ contacts, posts: posts.length, routes }, { contacts: 1, posts: 1, routes: ["/my/company"] });
});

test("인증된 회사의 정보를 바꾸지 않으면 저장이 비활성화되고 요청을 보내지 않는다",async t=>{
 const routes=recordReplacements(t);profileServer(t);const read=globalThis.fetch;let writes=0;
 t.mock.method(globalThis,"fetch",async(url,init={})=>{if(init.method==="PATCH")writes++;return read(url,init);});
 await mounted(t,React.createElement(Controller,{view:"edit"}));assert.equal(button("저장하기").disabled,true);await click(button("저장하기"));assert.equal(writes,0);assert.deepEqual(routes,[]);
});
test("live editor uses actual address and disables unsupported changes, preview keeps photo input",async t=>{
 profileServer(t);
 const root=await mounted(t,React.createElement(Screen,{data:data(),view:"edit"}));
 assert.equal(document.querySelector('input[aria-label="기본 주소"]').value,"부산광역시 해운대구");assert.equal(document.querySelector('input[aria-label="상세 주소"]').value,"테스트로 3");assert.doesNotMatch(document.body.textContent,/대전광역시/);assert.equal(document.querySelector('input[type="file"]'),null);assert.match(document.body.textContent,/프로필 사진은 고르는 즉시 저장돼요/);assert.ok([...document.querySelectorAll("input[disabled]")].some(input=>input.value==="123-45-67890"));
 await act(async()=>root.render(React.createElement(Screen,{data:data(),view:"edit",preview:true})));assert.ok(document.querySelector('input[type="file"]'));
});
function photoServer(t,confirm){const calls=[];profileServer(t);const read=globalThis.fetch;t.mock.method(globalThis,"fetch",async(url,init={})=>{const u=new URL(url);if(u.pathname.endsWith("/profile-photo/upload-sessions")){calls.push("session");return ok({uploadId:"40000000-0000-0000-0000-000000000281",upload:{method:"PUT",url:"https://objects.example.test/upload-token",headers:{"Content-Type":"image/png"},expiresAt:"2026-12-05T10:10:00+09:00"}});}if(u.hostname==="objects.example.test"){calls.push("storage");return new Response(null,{status:200});}if(u.pathname.endsWith("/profile-photo")){calls.push("confirm");return confirm();}return read(url,init);});return calls;}
async function choosePhoto(file){const input=document.querySelector('input[aria-label="회사 프로필 사진"]');Object.defineProperty(input,"files",{value:[file],configurable:true});await act(async()=>input.dispatchEvent(new window.Event("change",{bubbles:true})));for(let i=0;i<5;i++)await settle();}
const photoFile=(type="image/png",size=4)=>new File([new Uint8Array(size)],"logo.png",{type});
test("edit view uploads the photo immediately and shows the new photo from the confirmed profile",async t=>{
 const calls=photoServer(t,()=>ok({...basic(),profilePhotoUrl:"https://objects.example.test/new-photo"}));
 await mounted(t,React.createElement(Controller,{view:"edit"}));await choosePhoto(photoFile());
 assert.deepEqual(calls,["session","storage","confirm"]);
 assert.match(document.querySelector('[role="img"][aria-label="회사 프로필"]').style.backgroundImage,/new-photo/);
 assert.match(document.querySelector('[aria-label="프로필 사진 상태"]').textContent,/프로필 사진을 바꿨어요/);
});
test("save button stays disabled while the photo is uploading",async t=>{
 let finish;photoServer(t,()=>new Promise(resolve=>{finish=()=>resolve(ok({...basic(),profilePhotoUrl:"https://objects.example.test/new-photo"}));}));
 await mounted(t,React.createElement(Controller,{view:"edit"}));await inputValue(document.querySelector('input[type="tel"]'),"051-999-1111");await choosePhoto(photoFile());
 const saveButton=()=>[...document.querySelectorAll('button[type="submit"]')].find(b=>b.textContent.includes("저장"));
 assert.equal(saveButton().disabled,true);
 await act(async()=>finish());for(let i=0;i<5;i++)await settle();
 assert.equal(saveButton().disabled,false);
});
for (const success of [true, false]) {
  test(`사진 업로드 중에는 전체 재조회를 막고 ${success ? "성공" : "실패"}하면 다시 조회할 수 있다`, async t => {
    const pending = Promise.withResolvers();
    const calls = photoServer(t, () => pending.promise);
    let reads = 0;
    overrideProfileRequests(t, path => {
      if (path.endsWith("/profile-change-proposals") && ++reads === 1) return Response.json({ isSuccess: false }, { status: 503 });
    });
    await mounted(t, React.createElement(Controller, { view: "edit" }));
    assert.equal(button("다시 불러오기").disabled, false);
    await choosePhoto(photoFile());
    assert.deepEqual(calls, ["session", "storage", "confirm"]);
    assert.equal(button("다시 불러오기").disabled, true);
    await click(button("다시 불러오기"));
    assert.equal(reads, 1);
    assert.equal(document.querySelector('input[type="tel"]').matches(":disabled"), false);
    await finishRequest(pending, success
      ? ok({ ...basic(), profilePhotoUrl: "https://objects.example.test/new-photo" })
      : Response.json({ isSuccess: false, code: "COMPANY_PROFILE_PHOTO_TOO_LARGE", message: "합성" }, { status: 413 }));
    assert.equal(button("다시 불러오기").disabled, false);
    await click(button("다시 불러오기"));
    assert.equal(reads, 2);
    assert.doesNotMatch(document.body.textContent, /다시 불러오기/);
  });
}
test("wrong type, too large or rejected photo keeps the previous photo and explains why",async t=>{
 for(const [file,confirm,expected,expectedCalls] of [
  [photoFile("image/gif"),null,/JPG 또는 PNG 파일만/,[]],
  [photoFile("image/png",5*1024*1024+1),null,/5MB 이하 파일만/,[]],
  [photoFile(),()=>Response.json({isSuccess:false,code:"COMPANY_PROFILE_PHOTO_TOO_LARGE",message:"합성"},{status:413}),/5MB 이하 파일만/,["session","storage","confirm"]],
 ]){
  await t.test(String(expected),async t=>{
   const calls=photoServer(t,confirm);
   await mounted(t,React.createElement(Controller,{view:"edit"}));await choosePhoto(file);
   assert.deepEqual(calls,expectedCalls);assert.equal(document.querySelector('[role="img"][aria-label="회사 프로필"]'),null);
   assert.match(document.querySelector('[aria-label="프로필 사진 상태"]').textContent,expected);
  });
 }
});
async function pick(label,option){await click(document.querySelector(`button[aria-label="${label}"]`));await click([...document.querySelectorAll('[role="option"]')].find(o=>(o.getAttribute("aria-label")??o.textContent.trim())===option));}
function basicInformationServer(t,respond){const writes=[];profileServer(t);const read=globalThis.fetch;t.mock.method(globalThis,"fetch",async(url,init={})=>{const u=new URL(url);if(u.pathname==="/api/v1/industries")return ok({items:[{industryId:9,code:"1440",name:"토공사업",classificationCode:null,classificationName:null,categoryCodes:[]}],totalCount:1});if(u.pathname.endsWith("/basic-information")){const body=JSON.parse(init.body);writes.push({method:init.method,body});return respond(body);}if(init.method&&init.method!=="GET")writes.push({method:init.method,path:u.pathname});return read(url,init);});return writes;}
test("나의 회사 정보와 관리 화면은 개업일의 연월을 표시하고 설립연도로 대체하지 않는다", async t => {
  for (const view of ["dashboard", "detail"]) {
    await t.test(view, async t => {
      const screen = openingDate => React.createElement(Screen, {
        data: { ...data(), basic: { ...basic(), openingDate } }, view,
      });
      const root = await mounted(t, screen("2009-02-03"));
      const opening = () => [...document.querySelectorAll("dt")].find(el => el.textContent === "개업일").nextElementSibling.textContent;
      assert.equal(opening(), "2009.02");
      await act(async () => root.render(screen(null)));
      assert.equal(opening(), "-");
      assert.doesNotMatch(document.body.textContent, /설립일|2019년 설립/);
    });
  }
});

test("주소는 시도에 맞는 구를 고르고 도로명과 우편번호, 상세 주소까지 함께 저장한다", async t => {
 const writes=basicInformationServer(t,body=>ok({...basic(),address:body.address,openingDate:body.openingDate}));
 await mounted(t,React.createElement(Controller,{view:"edit"}));
 const address=document.querySelector('input[aria-label="기본 주소"]');
 await inputValue(address,"경기도 수원시 영통구 예시로 10");
 await inputValue(document.querySelector('input[aria-label="우편번호"]'),"12345");
 assert.equal(button("주소 시·군·구").textContent,"수원시 영통구");
 await pick("주소 시·도","부산광역시");
 assert.equal(address.value,"부산광역시 예시로 10");
 await click(button("주소 시·군·구"));
 const options=[...document.querySelectorAll('[role="option"]')];
 assert.deepEqual(options.map(o=>o.textContent),["해운대구"]);
 await click(options[0]);
 await pick("주소 시·도","부산광역시");
 assert.equal(address.value,"부산광역시 해운대구 예시로 10");
 await pick("개업 연도","2008년");await pick("개업 월","1월");
 await click(button("개업 일"));
 const days=[...document.querySelectorAll('[role="option"]')];
 assert.deepEqual(days.slice(0,3).map(o=>o.textContent),["31","30","29"]);
 await click(days[1]);
 assert.deepEqual(writes,[]);
 await click(button("저장하기"));
 assert.equal(writes.length,1);
 assert.deepEqual(writes[0].body.address,{baseAddress:"부산광역시 해운대구 예시로 10",zipCode:"12345",detailAddress:"테스트로 3"});
 assert.equal(writes[0].body.openingDate,"2008-01-30");
});

test("회사 미리보기의 대덕구를 동구로 바꾸고 다른 시도에서도 하위 지역을 선택한다", async t => {
 const {createLiveFixtureRuntime}=await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/runtime.ts");
 const {handler}=createLiveFixtureRuntime("default");
 t.mock.method(globalThis,"fetch",(url,init={})=>handler(new URL(url),init));
 await mounted(t,React.createElement(Controller,{view:"edit"}));
 const address=document.querySelector('input[aria-label="기본 주소"]');
 assert.equal(address.value,"대전광역시 대덕구");
 await pick("주소 시·군·구","동구");
 assert.equal(address.value,"대전광역시 동구");
 for(const [province,district] of [["서울특별시","종로구"],["경상남도","함양군"]]){
  await pick("주소 시·도",province);
  assert.equal(address.value,province);
  await pick("주소 시·군·구",district);
  assert.equal(address.value,`${province} ${district}`);
 }
});

test("직접 입력한 행정구역 사이에 공백이 여러 개여도 기존 구를 빼고 도로명의 공백은 유지해 저장한다", async t => {
 const writes=basicInformationServer(t,body=>ok({...basic(),address:body.address,openingDate:body.openingDate}));
 await mounted(t,React.createElement(Controller,{view:"edit"}));
 await inputValue(document.querySelector('input[aria-label="기본 주소"]'),"부산광역시  해운대구 예시로  10");
 await pick("주소 시·도","경기도");
 await pick("주소 시·군·구","수원시");
 await pick("개업 연도","2008년");await pick("개업 월","1월");await pick("개업 일","30일");
 await click(button("저장하기"));
 assert.equal(writes[0].body.address.baseAddress,"경기도 수원시 예시로  10");
});

test("출장소 전체 이름에 시도가 없어도 선택한 시도와 도로명을 유지한다", async t => {
 profileServer(t);
 await mounted(t,React.createElement(Controller,{view:"edit"}));
 const address=document.querySelector('input[aria-label="기본 주소"]');
 await inputValue(address,"부산광역시 해운대구 예시로 10");
 for(const [province,district] of [["경기도","북부출장소"],["강원특별자치도","동해출장소"]]){
  await pick("주소 시·도",province);
  await pick("주소 시·군·구",district);
  assert.equal(address.value,`${province} ${district} 예시로 10`);
  assert.equal(button("주소 시·도").textContent,province);
  assert.equal(button("주소 시·군·구").textContent,district);
 }
});

test("지역 조회가 늦어도 직접 입력한 주소를 유지하고 세종은 한 번만 추가한다", async t => {
 profileServer(t);
 const read=globalThis.fetch;
 let finish;
 t.mock.method(globalThis,"fetch",async(url,init)=>new URL(url).pathname==="/api/v1/regions"
  ? new Promise(resolve=>{finish=()=>resolve(ok({items:regions}));}) : read(url,init));
 await mounted(t,React.createElement(Controller,{view:"edit"}));
 const address=document.querySelector('input[aria-label="기본 주소"]');
 await inputValue(address,"직접입력로 7");
 assert.equal(button("주소 시·도").disabled,true);
 await act(async()=>finish());
 assert.equal(address.value,"직접입력로 7");
 await pick("주소 시·도","세종특별자치시");await pick("주소 시·군·구","세종특별자치시");
 assert.equal(address.value,"세종특별자치시 직접입력로 7");
});

test("지역 목록 조회 실패 후 직접 입력한 주소를 재시도에 반영한다", async t => {
 profileServer(t);
 const read=globalThis.fetch;
 let first=true;
 t.mock.method(globalThis,"fetch",async(url,init)=>{
  if(new URL(url).pathname==="/api/v1/regions"&&first){first=false;return Response.json({isSuccess:false},{status:503});}
  return read(url,init);
 });
 await mounted(t,React.createElement(Controller,{view:"edit"}));
 const address=document.querySelector('input[aria-label="기본 주소"]');
 await inputValue(address,"경기도 수원시 예시로 3");
 await click(button("지역 다시 불러오기"));
 assert.equal(address.value,"경기도 수원시 예시로 3");
 assert.equal(button("주소 시·군·구").textContent,"수원시");
});

test("개업 연도와 일은 목록에 숫자만 표시하고 선택값과 읽어 주는 이름에 단위를 유지한다", async t => {
 profileServer(t);
 await mounted(t,React.createElement(Controller,{view:"edit"}));
 for(const [label,name,text] of [["개업 연도","2008년","2008"],["개업 월","1월","1월"],["개업 일","30일","30"]]){
  await click(button(label));
  const option=[...document.querySelectorAll('[role="option"]')].find(o=>o.textContent===text);
  assert.ok(option,`${label} 목록에 ${text} 표시`);
  assert.equal(option.getAttribute("aria-label")??option.textContent,name);
  await click(option);
  assert.equal(button(label).textContent,name);
 }
});

test("개업 날짜는 해당 월의 마지막 일부터 표시하고 다음 연도에 없는 윤일을 비운다", async t => {
 profileServer(t);
 await mounted(t,React.createElement(Controller,{view:"edit"}));
 await pick("개업 연도","2008년");await pick("개업 월","2월");
 await click(button("개업 일"));
 const days=[...document.querySelectorAll('[role="option"]')];
 assert.equal(days[0].textContent,"29");
 await click(days[0]);
 await pick("개업 연도","2009년");
 assert.equal(button("개업 일").textContent,"일");
});
async function editBasicInformation(){
 await inputValue(document.querySelector('input[aria-label="주력업종 검색"]'),"토공");await click(button("검색"));await click(button("토공사업 추가"));await click(button("토공사업 대표 업종으로 지정"));
 await inputValue(document.querySelector('input[aria-label="우편번호"]'),"48000");await inputValue(document.querySelector('input[aria-label="상세 주소"]'),"테스트로 5");
 await pick("개업 연도","2010년");await pick("개업 월","3월");await pick("개업 일","15일");
}
test("basic information edit saves industries, primary, address and opening date with one PUT then returns to detail",async t=>{
 const routes=recordReplacements(t);const writes=basicInformationServer(t,body=>ok({...basic(),primaryIndustry:{code:"1440",name:"토공사업"},primaryIndustries:[{code:"4991",name:"지붕판금"},{code:"1440",name:"토공사업"}],address:body.address,openingDate:body.openingDate}));
 await mounted(t,React.createElement(Controller,{view:"edit"}));await editBasicInformation();await click(button("저장하기"));
 assert.deepEqual(writes,[{method:"PUT",body:{industryCodes:["4991","1440"],primaryIndustryCode:"1440",address:{zipCode:"48000",baseAddress:"부산광역시 해운대구",detailAddress:"테스트로 5"},openingDate:"2010-03-15"}}]);
 assert.deepEqual(routes,["/my/company"]);
});
test("rejected basic information shows the server reason, keeps the editor and skips later writes",async t=>{
 for(const [status,code,message,expected] of [[400,"C001","선택할 수 없는 업종이 포함되어 있습니다.",/입력값을 확인해 주세요: 선택할 수 없는 업종이 포함되어 있습니다/],[403,"CM005","권한 없음",/회사 정보를 수정할 권한이 없어요/]]){
  await t.test(String(status),async t=>{
   const routes=recordReplacements(t);const writes=basicInformationServer(t,()=>Response.json({isSuccess:false,code,message},{status}));
   await mounted(t,React.createElement(Controller,{view:"edit"}));await editBasicInformation();await inputValue(document.querySelector('input[type="tel"]'),"051-999-0000");await click(button("저장하기"));
   assert.equal(writes.length,1);assert.equal(writes[0].method,"PUT");assert.deepEqual(routes,[]);
   assert.match(document.querySelector('[role="status"]').textContent,expected);assert.equal(document.querySelector('input[aria-label="상세 주소"]').value,"테스트로 5");
  });
 }
});
test("incomplete opening date is reported before any request",async t=>{
 const routes=recordReplacements(t);const writes=basicInformationServer(t,()=>ok(basic()));
 await mounted(t,React.createElement(Controller,{view:"edit"}));await pick("개업 연도","2010년");await click(button("저장하기"));
 assert.deepEqual(writes,[]);assert.deepEqual(routes,[]);assert.match(document.querySelector('[role="status"]').textContent,/연·월·일을 모두/);
});
test("live amount editor preserves twenty digits through display and submit",async t=>{
 profileServer(t);
 const amount="99999999999999999999";const profile=data();profile.capabilities.industries[0].assessments[0].amountKrw=amount;let saved;
 await mounted(t,React.createElement(Screen,{data:profile,view:"edit",onSave:async draft=>{saved=draft}}));
 const input=document.querySelector('input[aria-label="시공능력평가액"]');
 assert.equal(input.maxLength,20);assert.equal(input.value,amount);
 assert.match(input.closest("label").textContent,/99,999,999,999,999,999,999원/);
 assert.equal(button("+1천 만원").disabled,true);
 await inputValue(document.querySelector('input[type="tel"]'),"051-222-3333");
 await act(async()=>document.querySelector("form").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true})));
 assert.equal(saved.assessments.a.amountKrw,amount);
});
test("amount input supports blocked registration fields without imposing a required value",async t=>{
 const root=await mounted(t,React.createElement(DigitAmount,{value:"",onChange:()=>{},maxLength:20,disabled:true,required:false}));
 let input=document.querySelector('input[aria-label="시공능력평가액"]');assert.equal(input.maxLength,20);assert.equal(input.disabled,true);assert.equal(input.required,false);
 await act(async()=>root.render(React.createElement(DigitAmount,{value:"120000000",onChange:()=>{}})));
 input=document.querySelector('input[aria-label="시공능력평가액"]');assert.equal(input.maxLength,15);assert.equal(input.disabled,false);assert.equal(input.required,true);assert.match(input.closest("label").textContent,/120,000,000원/);
});
test("409 decision refreshes proposal and clears selection before retrying with newest version",async t=>{
 const versions=[];let first=true;const reads=profileServer(t,{decision:body=>{versions.push(body.items[0].expectedVersion);if(first){first=false;return Response.json({isSuccess:false,data:{proposal:proposal(2),conflictReason:"VERSION_CONFLICT"}},{status:409})}return ok({proposal:proposal(2),conflictReason:null})}});
 await mounted(t,React.createElement(Controller,{view:"detail"}));await click(button("새로 확인된 회사 정보"));await click(document.querySelector('input[type="checkbox"]'));await click(button("선택한 정보 업데이트"));
 assert.ok(reads()>=2);assert.equal(document.querySelector('input[type="checkbox"]').checked,false);assert.match(document.body.textContent,/다른 사용자가 정보를 변경/);await click(document.querySelector('input[type="checkbox"]'));await click(button("선택한 정보 업데이트"));assert.deepEqual(versions,[1,2]);
});
test("explicit reload resets stale editor values while keeping the same assessment ID",async t=>{
 profileServer(t,{partial:true});await mounted(t,React.createElement(Controller,{view:"edit"}));assert.equal(document.querySelector('input[type="tel"]').value,"051-111-2222");await click(button("다시 불러오기"));assert.equal(document.querySelector('input[type="tel"]').value,"051-999-8888");
});
test("409 response proposal survives a failed follow-up proposal list read",async t=>{
 const versions=[];let failList=false;profileServer(t,{decision:body=>{versions.push(body.items[0].expectedVersion);failList=true;return Response.json({isSuccess:false,data:{proposal:proposal(2),conflictReason:"VERSION_CONFLICT"}},{status:409})}});const fetchProfile=globalThis.fetch;t.mock.method(globalThis,"fetch",async(url,init)=>failList&&new URL(url).pathname.endsWith("profile-change-proposals")?Response.json({isSuccess:false},{status:503}):fetchProfile(url,init));
 await mounted(t,React.createElement(Controller,{view:"detail"}));await click(button("새로 확인된 회사 정보"));await click(document.querySelector('input[type="checkbox"]'));await click(button("선택한 정보 업데이트"));assert.equal(document.querySelector('input[type="checkbox"]').checked,false);await click(document.querySelector('input[type="checkbox"]'));await click(button("선택한 정보 업데이트"));assert.deepEqual(versions,[1,2]);
});
test("own leave requires explicit confirmation and refreshes company context",async t=>{
 let refresh=0,request=null;t.mock.method(globalThis,"fetch",async(url,init)=>{request={path:new URL(url).pathname,body:JSON.parse(init.body)};return ok({status:"LEFT",version:8})});
 await mounted(t,React.createElement(Leave,{member:{accountId:42,membershipId:12,version:7,capabilities:{canLeave:true}},accountId:42,accessToken:"test-token",refreshContext:async()=>{refresh++},reload:async()=>{}}));assert.equal(button("회사에서 나가기").disabled,true);await click(document.querySelector('input[type="checkbox"]'));await click(button("회사에서 나가기"));assert.equal(request.path,"/api/v1/company-memberships/12/leave");assert.equal(request.body.expectedVersion,7);assert.equal(refresh,1);
});
test("same-company account change remounts local draft and waits for the new permissions",async t=>{
 let resolveB;globalThis.__companyAuth={status:"authenticated",authentication:{account:{id:42},accessToken:"a-token",companyContext:{companyId:77}},refreshAuthentication:async()=>globalThis.__companyAuth.authentication};
 t.mock.method(globalThis,"fetch",async(url,init)=>new Headers(init.headers).get("Authorization")==="Bearer b-token"?await new Promise(resolve=>{resolveB=resolve}):ok({permissionCodes:["COMPANY_INFORMATION_EDIT"]}));
 function Draft(){const [value,setValue]=useState(0);return React.createElement("button",{onClick:()=>setValue(1)},`draft:${value}`)}
 const root=await mounted(t,React.createElement(Access,null,React.createElement(Draft)));await click(button("draft:0"));assert.ok(button("draft:1"));globalThis.__companyAuth={...globalThis.__companyAuth,authentication:{account:{id:43},accessToken:"b-token",companyContext:{companyId:77}}};await act(async()=>root.render(React.createElement(Access,null,React.createElement(Draft))));assert.doesNotMatch(document.body.textContent,/draft:1/);await act(async()=>resolveB(ok({permissionCodes:["COMPANY_INFORMATION_VIEW"]})));await settle();assert.ok(button("draft:0"));
});
test("document retry uses candidate version, keeps stable key and exposes refreshed status",async t=>{
 let retried=false;const requests=[];t.mock.method(globalThis,"fetch",async(url,init={})=>{const p=new URL(url).pathname;if(p.endsWith("ocr-attempts")){requests.push({path:p,key:new Headers(init.headers).get("Idempotency-Key")});retried=true;return ok({status:"OCR_PENDING"})}if(p.endsWith("access-tickets"))return ok({url:"https://objects.test/preview",expiresAt:"later"});if(p.endsWith("/versions"))return ok([{versionId:"v1",current:true,status:"VERIFIED",filename:"old.pdf",modifiedAt:"2026-10-19T00:00:00Z",sizeBytes:3,pageCount:1,versionNumber:1}]);return ok({documentId:"d",versionId:"v2",status:retried?"OCR_PENDING":"OCR_FAILED",canRetry:!retried,retryExpiresAt:"2099-10-19T00:00:00Z",filename:"new.pdf",pageCount:null,current:false,versionNumber:2,updatedAt:retried?"2026-10-19T00:01:00Z":"2026-10-19T00:00:00Z"})});
 await mounted(t,React.createElement(Detail,{documentId:"d"}));await click(button("문서 인식 재시도"));assert.equal(requests[0].path,"/api/v1/company-documents/d/versions/v2/ocr-attempts");assert.ok(requests[0].key);assert.match(document.body.textContent,/상태를 자동으로 확인/);
});

test("processing document reload preserves same-version preview and hides old preview while a new version ticket loads",async t=>{
 let current="v1",resolveNew;const tickets=[];t.mock.method(globalThis,"fetch",async(url)=>{const p=new URL(url).pathname;if(p.endsWith("access-tickets")){tickets.push(p);if(p.includes("/v2/"))return await new Promise(resolve=>{resolveNew=resolve});return ok({url:"https://objects.test/v1",expiresAt:"later"})}if(p.endsWith("/versions"))return ok([]);return ok({documentId:"d",versionId:current,status:"VERIFICATION_PENDING",canRetry:false,filename:current+".pdf",pageCount:1,current:true,versionNumber:current==="v1"?1:2,updatedAt:"2026-10-19T00:00:00Z"})});
 await mounted(t,React.createElement(Detail,{documentId:"d"}));assert.equal(document.querySelector("[data-preview-url]").dataset.previewUrl,"https://objects.test/v1");await click(button("상태 새로고침"));assert.equal(document.querySelector("[data-preview-url]").dataset.previewUrl,"https://objects.test/v1");assert.equal(tickets.length,1);current="v2";await click(button("상태 새로고침"));assert.equal(document.querySelector("[data-preview-url]"),null);await act(async()=>resolveNew(ok({url:"https://objects.test/v2",expiresAt:"later"})));await settle();assert.equal(document.querySelector("[data-preview-url]").dataset.previewUrl,"https://objects.test/v2");
});
test("leave conflict plus failed reload stays recoverable without an unhandled rejection",async t=>{
 let reads=0;t.mock.method(globalThis,"fetch",async()=>Response.json({isSuccess:false,error:{code:"COMPANY_MEMBERSHIP_VERSION_CONFLICT"}},{status:409}));
 await mounted(t,React.createElement(Leave,{member:{accountId:42,membershipId:12,version:7,capabilities:{canLeave:true}},accountId:42,accessToken:"test-token",refreshContext:async()=>{},reload:async()=>{if(reads++===0)throw new Error("offline")}}));await click(document.querySelector('input[type="checkbox"]'));await click(button("회사에서 나가기"));assert.match(document.body.textContent,/최신 회사 상태도 확인하지 못했어요/);assert.equal(button("회사에서 나가기").disabled,true);await click(button("회사 정보 다시 불러오기"));assert.match(document.body.textContent,/최신 회사 상태를 확인했어요/);assert.equal(document.querySelector('input[type="checkbox"]').disabled,false);assert.equal(reads,2);
});
test("미리보기 직접 편집에서 서버를 호출하지 않고 주소 원문을 편집한다", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw new Error("offline"); });
  await mounted(t, React.createElement(Screen, { view: "edit", preview: true, data: data() }));
  await click(document.querySelector('summary[aria-label="주소 편집"]'));
  const address = document.querySelector('input[aria-label="기본 주소"]');
  assert.equal(address.value, basic().address.baseAddress);
  await inputValue(address, "대전광역시 대덕구 테스트로 1");
  assert.equal(address.value, "대전광역시 대덕구 테스트로 1");
  assert.equal(fetch.mock.callCount(), 0);
});

test("삭제가 끝나도 이전 목록이 오면 저장 화면에 재조회 안내가 남는다", async t => {
  const { reload } = await deleteAssessment(t, { last: true });
  const phone = () => document.querySelector('input[type="tel"]');
  await inputValue(phone(), "051-888-0000");
  await finishRequest(reload, ok(capabilities()));
  assert.match(document.body.textContent, /평가 항목은 삭제했지만 최신 목록을 확인하지 못했어요/);
  assert.doesNotMatch(document.body.textContent, /다시 불러오기/);
  const reads = [];
  overrideProfileRequests(t, path => {
    reads.push(path);
    return ok({ ...capabilities(), industries: [], representativeAssessmentId: null });
  });
  await click(button("삭제 결과 다시 확인"));
  assert.deepEqual(reads, ["/api/v1/companies/77/construction-capability-assessments"]);
  assert.equal(phone().value, "051-888-0000");
  assert.doesNotMatch(document.body.textContent, /삭제 결과 다시 확인/);
  assert.equal(document.querySelector('input[aria-label$="시공능력평가액"]').value, "");
});

for (const lost of [false, true]) {
  test("관리창에서 첫 실적을 추가한 뒤 직접 입력으로 중복 등록할 수 없다 · " + (lost ? "응답 유실" : "재조회 실패"), async t => {
    profileServer(t);
    let reads = 0, posts = 0;
    overrideProfileRequests(t, (path, init) => {
      if (path === "/api/v1/industries") return ok({ items: [{ industryId: 8, code: "4991", name: "지붕판금" }], totalCount: 1 });
      if (!path.endsWith("/construction-capability-assessments")) return;
      if (init.method === "POST") {
        posts++;
        if (lost) throw new Error("offline");
        return ok({ assessmentId: "a", version: 1 });
      }
      if (++reads === 1) return ok({ ...capabilities(), industries: [], representativeAssessmentId: null });
      if (reads === 2 && !lost) throw new Error("offline");
      return ok(capabilities());
    });
    await mounted(t, React.createElement(Controller, { view: "edit" }));
    await click(button("실적 항목 추가·삭제"));
    const fields = document.querySelectorAll('[role="dialog"] form input');
    await inputValue(fields[0], "첫 실적");
    await inputValue(fields[1], "100");
    await clickButtons("평가 항목 추가", "닫기");
    assert.match(document.body.textContent, /추가 결과를 다시 확인/);
    assert.equal(document.querySelector('input[aria-label$="시공능력평가액"]'), null);
    await click(button("저장하기"));
    assert.equal(posts, 1);
    await clickButtons("실적 항목 추가·삭제", "추가 결과 다시 확인");
    assert.equal(document.querySelector('input[aria-label$="시공능력평가액"]').value, "100");
    assert.equal(posts, 1);
  });
}

async function addManagedAssessment(t, respond) {
  profileServer(t);
  overrideProfileRequests(t, respond);
  await mounted(t, React.createElement(Controller, { view: "edit" }));
  await click(button("실적 항목 추가·삭제"));
  const select = document.querySelector('select[aria-label="추가할 평가 업종"]');
  await act(async () => { select.value = "8"; select.dispatchEvent(new window.Event("change", { bubbles: true })); });
  const fields = document.querySelectorAll('[role="dialog"] form input');
  await inputValue(fields[0], "평가 추가");
  await inputValue(fields[1], "1000");
  await click(button("평가 항목 추가"));
}

async function deleteAssessment(t, { last = false, status = 204, missingCertifications = false, updates } = {}) {
  const writes = firstAssessmentServer(t, () => ok({ assessmentId: "새 실적", version: 1 }));
  const reload = Promise.withResolvers(), deletes = [];
  overrideProfileRequests(t, async (path, init) => {
    if (updates && path.endsWith("/public-certifications")) return ok({ items: [{ type: "WOMEN_OWNED", status: "NO", version: 1 }] });
    if (updates && path.endsWith("/public-certifications/WOMEN_OWNED")) return Response.json({ isSuccess: false }, { status: 403 });
    if (updates && path.endsWith("/construction-capability-assessments/b")) {
      const { amountKrw, expectedVersion } = JSON.parse(init.body);
      updates.push([amountKrw, expectedVersion]);
      return ok({ ...capabilities().industries[0].assessments[0], assessmentId: "b", amountKrw, version: expectedVersion + 1 });
    }
    if (missingCertifications && path.endsWith("/public-certifications")) return deletes.length
      ? ok({ items: [{ type: "WOMEN_OWNED", status: "YES", version: 1 }] }) : Response.json({ isSuccess: false }, { status: 503 });
    if (init.method === "DELETE") {
      deletes.push(path);
      return status === 204 ? new Response(null, { status }) : Response.json({ isSuccess: false }, { status });
    }
    if (path.endsWith("/construction-capability-assessments") && init.method !== "POST") {
      if (deletes.length) return (await reload.promise).clone();
      const profile = capabilities();
      const items = profile.industries[0].assessments;
      if (!last) items.push({ ...items[0], assessmentId: "b", assessmentSubjectName: "남은 항목", amountKrw: "200" });
      return ok(profile);
    }
  });
  await mounted(t, React.createElement(Controller, { view: "edit" }));
  const overflow = document.body.style.overflow;
  await clickButtons("실적 항목 추가·삭제", "항목 삭제", "취소", "항목 삭제", "평가 항목 삭제");
  if (status === 204) assert.equal(document.body.style.overflow, overflow);
  assert.deepEqual(deletes, ["/api/v1/companies/77/construction-capability-assessments/a"]);
  return { writes, reload };
}
test("삭제 직후 목록이 늦게 도착해도 그사이 저장한 항목의 금액과 버전이 유지된다", async t => {
  const updates = [];
  const { reload } = await deleteAssessment(t, { updates });
  const stale = capabilities();
  stale.representativeAssessmentId = "b";
  Object.assign(stale.industries[0].assessments[0], { assessmentId: "b", amountKrw: "200" });
  await saveAmount("300", "여성기업");
  assert.match(document.body.textContent, /1개 항목은 저장.*권한/);
  await finishRequest(reload, ok(stale));
  assert.equal(amount().value, "300");
  await saveAmount("400");
  assert.deepEqual(updates, [["300", 1], ["400", 2]]);
});
test("실적을 삭제한 뒤에도 처음 읽지 못한 기업 유형을 다시 불러올 수 있다", async t => {
  const { reload } = await deleteAssessment(t, { last: true, missingCertifications: true });
  await finishRequest(reload, ok({ ...capabilities(), industries: [] }));
  assert.match(document.body.textContent, /평가 항목을 삭제했어요.*일부 정보를 불러오지 못/);
  await click(button("다시 불러오기"));
  assert.equal(button("여성기업").getAttribute("aria-pressed"), "true");
  assert.doesNotMatch(document.body.textContent, /다시 불러오기/);
});
test("삭제가 확정된 실적은 재조회 전부터 편집과 관리 목록에서 사라지고 재조회 실패 후에도 돌아오지 않는다", async t => {
  const { reload } = await deleteAssessment(t);
  const amounts = () => [...document.querySelectorAll('input[aria-label$="시공능력평가액"]')].map(el => el.value);
  assert.deepEqual(amounts(), ["200"]);
  await finishRequest(reload, Response.json({ isSuccess: false }, { status: 403 }));
  assert.match(document.body.textContent, /삭제했지만.*목록/);
  assert.deepEqual(amounts(), ["200"]);
  if (!document.querySelector('[role="dialog"]')) await click(button("실적 항목 추가·삭제"));
  assert.deepEqual(document.querySelector('[role="dialog"]').textContent.match(/기본 실적|남은 항목/g), ["남은 항목"]);
});
test("삭제 재조회 실패 후 첫 실적 응답이 끊겨도 전체 재조회로 등록 결과를 확인할 수 있다", async t => {
  const { reload } = await deleteAssessment(t, { last: true });
  await finishRequest(reload, failedResponse());
  let posts = 0, reads = 0;
  overrideProfileRequests(t, (path, init) => {
    if (!path.endsWith("/construction-capability-assessments")) return;
    if (init.method === "POST") {
      posts++;
      throw new Error("offline");
    }
    reads++;
    return ok(capabilities());
  });
  await clickButtons("+1억", "저장하기");
  assert.equal(button("저장하기").disabled, true);
  assert.equal(button("삭제 결과 다시 확인").disabled, true);
  await click(button("삭제 결과 다시 확인"));
  assert.match(document.body.textContent, /추가 결과를 확인하지 못/);
  assert.deepEqual({ posts, reads }, { posts: 1, reads: 0 });
  await click(button("다시 불러오기"));
  assert.deepEqual({ posts, reads }, { posts: 1, reads: 1 });
  assert.doesNotMatch(document.body.textContent, /삭제 결과 다시 확인/);
  await inputValue(document.querySelector('input[type="tel"]'), "042-123-1234");
  assert.equal(button("저장하기").disabled, false);
});

test("마지막 실적 삭제 후 관리창이 닫히고 재조회 오류가 나도 새 평가액을 한 번 등록할 수 있다", async t => {
  const { writes, reload } = await deleteAssessment(t, { last: true });
  assert.ok(!document.querySelector('[role="dialog"]'));
  assert.equal(amount().value, "");
  await finishRequest(reload, Response.json({ isSuccess: false }, { status: 503 }));
  assert.match(document.body.textContent, /삭제했지만.*목록/);
  await clickButtons("+1억", "저장하기");
  assert.deepEqual(writes.map(x => [x.industryId, x.amountKrw]), [[12, "100000000"]]);
});
test("실적 삭제 요청이 실패하면 기존 평가액을 유지한다", async t => {
  await deleteAssessment(t, { last: true, status: 403 });
  assert.equal(amount().value, "100");
  assert.match(document.body.textContent, /삭제 결과를 확인하지 못/);
});
for (const [failure, expectedReads] of [["추가 응답 유실", 2], ["목록 조회 권한 오류", 3]]) {
  test(`${failure} 후 재진입해도 실적 중복 추가를 막고 재확인 중에는 관리창을 잠근다`, async t => {
    const pending = Promise.withResolvers();
    let reads = 0, posts = 0;
    await addManagedAssessment(t, (path, init) => {
      if (!path.endsWith("/construction-capability-assessments")) return;
      if (init.method === "POST") {
        posts++;
        if (failure === "추가 응답 유실") throw new Error("응답 끊김");
        return ok({ assessmentId: "b", version: 1 });
      }
      if (++reads === 1) return;
      return reads < expectedReads ? Response.json({ isSuccess: false }, { status: 403 }) : pending.promise;
    });
    if (failure === "목록 조회 권한 오류") assert.match(document.querySelector('[role="dialog"] [role="status"]').textContent, /평가 항목은 추가했지만/);
    assert.equal(posts, 1);
    await clickButtons("닫기", "실적 항목 추가·삭제");
    assert.equal(button("평가 항목 추가").disabled, true);
    await clickButtons("추가 결과 다시 확인", "추가 결과 다시 확인", "닫기");
    assert.ok(document.querySelector('[role="dialog"]'));
    assert.equal(reads, expectedReads);
    const refreshed = capabilities();
    const original = refreshed.industries[0].assessments[0];
    refreshed.industries[0].assessments.push({ ...original, assessmentId: "b" });
    await finishRequest(pending, ok(refreshed));
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.equal(posts, 1);
    await inputValue(document.querySelector('input[type="tel"]'), "042-777-4444");
    await settle();
    assert.equal(document.querySelector('input[type="tel"]').value, "042-777-4444");
  });
}
test("미인증 회사는 개업일을 임의로 만들지 않고 평가액이 없을 때 모름을 선택하면 신규 등록을 생략한다", async t => {
  const profile = data();
  profile.basic.verificationStatus = "UNVERIFIED";
  profile.capabilities.industries = [];
  let saved;
  await mounted(t, React.createElement(Screen, { data: profile, view: "edit", onSave: async draft => { saved = draft; } }));
  assert.equal(document.querySelector('[aria-label="개업 연도"]'), null);
  await clickButtons("+1억", "네, 있어요", "잘 모르겠어요!", "저장하기");
  assert.equal(saved.firstAssessment, undefined);
  assert.equal(saved.basicInformation.openingYear, "");
});

test("unknown capability create remains blocked when reload is partial",async t=>{
 let creates=0;let partial=true;t.mock.method(globalThis,"fetch",async()=>{creates++;throw new Error("network response lost")});await mounted(t,React.createElement(CapabilityManager,{data:data(),onChanged:async()=>partial}));
 const select=document.querySelector('select[aria-label="추가할 평가 업종"]');await act(async()=>{select.value="8";select.dispatchEvent(new window.Event("change",{bubbles:true}))});const fields=document.querySelectorAll('form input');
 for(const [el,value] of [[fields[0],"새 평가"],[fields[1],"99999999999999999999"]])await act(async()=>{Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set.call(el,value);el.dispatchEvent(new window.Event("input",{bubbles:true}))});
 await act(async()=>document.querySelector("form").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true})));await settle();assert.equal(creates,1);assert.equal(button("평가 항목 추가").disabled,true);await click(button("추가 결과 다시 확인"));assert.equal(button("평가 항목 추가").disabled,true);partial=false;await click(button("추가 결과 다시 확인"));assert.equal(button("평가 항목 추가").disabled,false);
});

for (const verification of ["VERIFIED", "UNVERIFIED"]) {
 test(`회사 직접 편집 전에 갱신 방법을 알리고 그대로 두면 이동하지 않는다 (${verification})`,async t=>{
  globalThis.__companyNavigation=[];window.history.replaceState(null,"","/preview/live/my/company?state=company");
  t.after(()=>{delete globalThis.__companyNavigation;window.history.replaceState(null,"","/my/company")});
  const profile=data();profile.basic.verificationStatus=verification;
  await mounted(t,React.createElement(Screen,{data:profile,view:"detail"}));
  await click(button("직접 편집"));assert.equal(globalThis.__companyNavigation.length,0);
  const dialog=document.querySelector('[role="dialog"]');
  assert.equal(button(verification === "UNVERIFIED" ? "최신정보 불러오기" : "최신 정보 불러오기").disabled, false);
  assert.equal(dialog.querySelector("h2").textContent,"회사 정보를 직접 입력할까요?");
  assert.ok(dialog.textContent.includes("직접 수정한 정보로 내용을 변경할까요?[최신 정보 불러오기]를 통해 언제든자동 연동 데이터로 갱신할 수 있어요."));
  assert.deepEqual([...dialog.querySelectorAll("button")].map(el=>el.getAttribute("aria-label")||el.textContent),["닫기","직접 입력하기","그대로 두기"]);
  await click(button("그대로 두기"));assert.equal(document.querySelector('[role="dialog"]'),null);assert.equal(globalThis.__companyNavigation.length,0);
  await click(button("직접 편집"));await click(button("직접 입력하기"));
  assert.deepEqual(globalThis.__companyNavigation,["/preview/live/my/company/edit?state=company"]);
 });
}

const noAssessments = { ...capabilities(), representativeAssessmentId: null, representativeStatus: "NONE", industries: [] };

function companyRefreshServer(t, { empty = false, primary = basic().primaryIndustry, industry = "SUCCESS", report = "NO_DATA", performance = "NO_DATA", readFailure = false, pending = false, history = [], respond = ok } = {}) {
  profileServer(t);
  const baseFetch = globalThis.fetch;
  const steps = [
    { type: "G2B_CAPABILITY_REPORT", status: report },
    { type: "NARA_REGISTERED_INDUSTRIES", status: industry },
    { type: "PUBLIC_PROCUREMENT_CONSTRUCTION_PERFORMANCE", status: performance },
  ];
  let refreshes = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/profile-enrichment-runs")) {
      refreshes++;
      return respond({ id: "run", status: "COMPLETED", totalSteps: 3, completedSteps: 3, steps });
    }
    if (path.endsWith("/companies/77")) return ok({ ...basic(), primaryIndustry: primary, verificationStatus: "UNVERIFIED" });
    if (empty && path.endsWith("/construction-capability-assessments")) return ok(noAssessments);
    if (!pending && path.endsWith("/profile-change-proposals")) return ok({ items: history, page: 0, size: 2, totalPages: history.length ? 1 : 0, totalElements: history.length });
    if (refreshes && readFailure && path.endsWith("/public-certifications")) return Response.json({ isSuccess: false }, { status: 503 });
    return baseFetch(url, init);
  });
  return () => refreshes;
}

test("미인증 회사는 응답을 기다리는 동안 조회 문구만 보이고 조회가 끝나면 실적 안내를 보여준다", async t => {
  const reply = Promise.withResolvers();
  companyRefreshServer(t, { respond: async run => { await reply.promise; return ok(run); } });
  await mounted(t, React.createElement(Controller, { view: "detail" }));
  await click(button("최신 정보 불러오기"));
  assert.equal(document.querySelector('[role="status"]').textContent, "최신정보를 불러오는중...");
  assert.equal(document.querySelector('[role="dialog"]'), null);
  await act(async () => reply.resolve());
  await settle();
  assert.doesNotMatch(document.body.textContent, /불러오는중/);
  assert.match(document.querySelector('[role="dialog"]').textContent, /회사 정보만 먼저/);
});

test("회사 정보만 가져온 경우 닫기와 다음에 하기는 그대로 두고 직접 입력하기만 편집 화면으로 이동한다", async t => {
  const refreshes = companyRefreshServer(t, { empty: true });
  globalThis.__companyNavigation = [];
  t.after(() => { delete globalThis.__companyNavigation; });
  await mounted(t, React.createElement(Controller, { view: "detail" }));
  for (const action of ["다음에 하기", "닫기", "직접 입력하기"]) {
    await click(button("최신 정보 불러오기"));
    const dialog = document.querySelector('[role="dialog"]');
    assert.ok(dialog, "실적이 없을 때 직접 입력 안내가 보여야 합니다.");
    assert.match(dialog.textContent, /회사 정보만 먼저 불러왔어요!/);
    assert.match(dialog.textContent, /실적은 불러올 수 없었어요/);
    assert.deepEqual(globalThis.__companyNavigation, []);
    await click(button(action));
    assert.equal(document.querySelector('[role="dialog"]'), null);
  }
  assert.equal(refreshes(), 3);
  assert.deepEqual(globalThis.__companyNavigation, ["/my/company/edit"]);
});

test("첫 실적은 주력 업종과 코드가 같은 검색 결과로만 등록하며 검색 실패 후 다시 시도할 수 있다", async t => {
  const creates = [], searches = [];
  const other = { industryId: 50, code: "4992", name: "지붕판금", classificationCode: null, classificationName: null, categoryCodes: [] };
  const reply = Promise.withResolvers();
  let reads = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname === "/api/v1/industries") {
      searches.push(searchParams.get("keyword"));
      if (searches.length === 1) return Response.json({ isSuccess: false }, { status: 503 });
      if (searches.length === 2) return ok({ items: [other], totalCount: 1 });
      await reply.promise;
      return ok({ items: [other, { ...other, industryId: 72, code: "4991" }], totalCount: 2 });
    }
    if (pathname === "/api/v1/companies/77/construction-capability-assessments" && init.method === "POST") {
      creates.push(JSON.parse(init.body));
      return ok(capabilities().industries[0].assessments[0]);
    }
    throw new Error(pathname);
  });
  await mounted(t, React.createElement(CapabilityManager, { data: { ...data(), capabilities: noAssessments }, onChanged: async () => { reads++; } }));
  const submit = button("평가 항목 추가");
  const form = submit.form;
  assert.match(form.textContent, /지붕판금/);
  const fields = form.querySelectorAll("input");
  await inputValue(fields[0], "첫 평가");
  await inputValue(fields[1], "120000000");
  for (let i = 0; i < 2; i++) {
    await click(submit);
    assert.equal(creates.length, 0);
    assert.equal(submit.disabled, false);
    assert.match(document.querySelector('[role="status"]').textContent, /주력 업종/);
  }
  await click(submit);
  assert.equal(submit.disabled, true);
  await act(async () => form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })));
  await act(async () => reply.resolve());
  await settle();
  assert.deepEqual(searches, ["지붕판금", "지붕판금", "지붕판금"]);
  assert.deepEqual(creates, [{ industryId: 72, assessmentSubjectName: "첫 평가", amountKrw: "120000000", assessmentYear: null, representativeLicense: null }]);
  assert.equal(reads, 1);
});

async function addAssessment() {
  await click(button("실적 항목 추가·삭제"));
  const select = document.querySelector('select[aria-label="추가할 평가 업종"]');
  if (!select.disabled) await act(async () => { select.value = "8"; select.dispatchEvent(new window.Event("change", { bubbles: true })); });
  const fields = select.form.querySelectorAll("input");
  await inputValue(fields[0], "추가 실적");
  await inputValue(fields[1], "300");
  await click(button("평가 항목 추가"));
}

for (const [scenario, inputs, conflict, restoreAfterReload] of [
  ["평가액을 건드리지 않으면", [], false],
  ["평가액을 원래대로 돌리면", ["150000000", "100000000"], false],
  ["재조회 뒤 처음 금액으로 돌리면", ["150000000"], false, true],
  ["평가액을 수정하면", ["150000000"], true],
]) {
  test(`다른 관리자가 1억을 2억으로 바꾼 뒤 실적을 추가할 때 ${scenario} ${conflict ? "수정 시작 버전으로 충돌을 알린다" : "전화번호만 저장한다"}`, async t => {
    const routes = recordReplacements(t), contacts = [], patches = [];
    profileServer(t, { contact: body => { contacts.push(body); return ok(body); } });
    const read = globalThis.fetch;
    const initial = capabilities().industries[0];
    const item = { ...initial.assessments[0], amountKrw: "100000000" };
    const latest = { ...item, amountKrw: "200000000", version: 2 };
    const added = { ...item, assessmentId: "b", assessmentSubjectName: "추가 실적", amountKrw: "300" };
    let created = false;
    t.mock.method(globalThis, "fetch", async (url, init = {}) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/construction-capability-assessments")) {
        if (init.method === "POST") { created = true; return ok(added); }
        return ok({ ...capabilities(), industries: [{ ...initial, assessments: created ? [latest, added] : [item] }] });
      }
      if (path.endsWith("/construction-capability-assessments/a") && init.method === "PATCH") {
        const patch = JSON.parse(init.body);
        patches.push(patch);
        return patch.expectedVersion === 2 ? ok({ ...latest, amountKrw: patch.amountKrw, version: 3 }) : Response.json({ isSuccess: false }, { status: 409 });
      }
      return read(url, init);
    });
    await mounted(t, React.createElement(Controller, { view: "edit" }));
    const amount = () => document.querySelector('input[aria-label$="시공능력평가액"]');
    await inputValue(document.querySelector('input[type="tel"]'), "051-888-0000");
    for (const value of inputs) await inputValue(amount(), value);
    await addAssessment();
    if (restoreAfterReload) await inputValue(amount(), "100000000");
    const displayed = amount().value;
    await click(button("저장하기"));
    assert.deepEqual(contacts, [{ telephoneNumber: "051-888-0000" }]);
    if (conflict) {
      assert.equal(displayed, "150000000");
      assert.deepEqual(patches, [{ amountKrw: "150000000", assessmentYear: 2025, representativeLicense: false, expectedVersion: 1 }]);
      assert.match(document.body.textContent, /다른 사용자가 변경한 정보/);
      assert.deepEqual(routes, []);
    } else {
      assert.deepEqual(patches, []);
      assert.equal(displayed, "200000000");
      assert.deepEqual(routes, ["/my/company"]);
    }
  });
}

test("세션 갱신 때 실적 조회가 실패했다가 복구되면 편집 중인 금액과 수정 시작 버전을 유지한다", async t => {
  profileServer(t);
  const read = globalThis.fetch, patches = [];
  const session = globalThis.__companySession;
  t.after(() => { globalThis.__companySession = session; });
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/construction-capability-assessments")) {
      if (globalThis.__companySession.accessToken === "offline") return Response.json({ isSuccess: false }, { status: 503 });
      const list = capabilities();
      if (globalThis.__companySession.accessToken === "recovered") {
        Object.assign(list.industries[0].assessments[0], { amountKrw: "200", version: 2 });
      }
      return ok(list);
    }
    if (path.endsWith("/construction-capability-assessments/a") && init.method === "PATCH") {
      patches.push(JSON.parse(init.body));
      return Response.json({ isSuccess: false }, { status: 409 });
    }
    return read(url, init);
  });
  const editor = () => React.createElement(Controller, { view: "edit" });
  const root = await mounted(t, editor());
  const refresh = async accessToken => {
    globalThis.__companySession = { ...session, accessToken };
    await act(async () => root.render(editor()));
    await settle();
  };
  const amount = () => document.querySelector('input[aria-label$="시공능력평가액"]');
  await inputValue(amount(), "250");
  await refresh("offline");
  assert.match(document.body.textContent, /일부 정보를 불러오지 못했어요/);
  await refresh("recovered");
  assert.equal(amount().value, "250");
  await click(button("저장하기"));
  assert.deepEqual(patches, [{ amountKrw: "250", assessmentYear: 2025, representativeLicense: false, expectedVersion: 1 }]);
  assert.match(document.body.textContent, /다른 사용자가 변경한 정보/);
});

for (const [scenario, editAgain, firstInput = "150"] of [
  ["성공한 실적은 재전송하지 않고 실패한 실적만 다시 저장한다", false],
  ["서버가 금액의 앞자리 0을 정리한 성공 응답도 다시 보내지 않는다", false, "0150"],
  ["성공한 실적을 다시 편집하면 최신 버전으로 저장한다", true],
]) {
  test(`실적 일부 저장 뒤 다른 관리자의 변경을 다시 읽으면 ${scenario}`, async t => {
    const routes = recordReplacements(t), patches = [];
    profileServer(t);
    const read = globalThis.fetch;
    const industry = capabilities().industries[0];
    const first = industry.assessments[0];
    const second = { ...first, assessmentId: "b", assessmentSubjectName: "두 번째 실적" };
    const added = { ...first, assessmentId: "c", assessmentSubjectName: "추가 실적", amountKrw: "300" };
    let created = false, fail = true;
    t.mock.method(globalThis, "fetch", async (url, init = {}) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/construction-capability-assessments")) {
        if (init.method === "POST") { created = true; return ok(added); }
        const assessments = created ? [{ ...first, amountKrw: "500", version: 3 }, second, added] : [first, second];
        return ok({ ...capabilities(), industries: [{ ...industry, assessments }] });
      }
      if (init.method === "PATCH") {
        const id = path.split("/").at(-1);
        const { amountKrw, expectedVersion } = JSON.parse(init.body);
        patches.push([id, amountKrw, expectedVersion]);
        if (id === "b" && fail) { fail = false; return Response.json({ isSuccess: false }, { status: 503 }); }
        if (id === "a" && created && expectedVersion !== 3) return Response.json({ isSuccess: false }, { status: 409 });
        return ok({ ...(id === "a" ? first : second), amountKrw: String(BigInt(amountKrw)), version: expectedVersion + 1 });
      }
      return read(url, init);
    });
    await mounted(t, React.createElement(Controller, { view: "edit" }));
    const amounts = () => [...document.querySelectorAll('input[aria-label$="시공능력평가액"]')];
    await inputValue(amounts()[0], firstInput);
    await inputValue(amounts()[1], "250");
    await click(button("저장하기"));
    assert.match(document.body.textContent, /1개 항목은 저장/);
    assert.deepEqual(patches, [["a", firstInput, 1], ["b", "250", 1]]);
    await addAssessment();
    const displayed = amounts().map(input => input.value);
    if (editAgain) await inputValue(amounts()[0], "550");
    await click(button("저장하기"));
    assert.deepEqual(patches.slice(2), editAgain ? [["a", "550", 3], ["b", "250", 1]] : [["b", "250", 1]]);
    assert.deepEqual(displayed, ["500", "250", "300"]);
    assert.deepEqual(routes, ["/my/company"]);
  });
}

for (const [scenario, existing, retry] of [
  ["첫 실적을 등록할 때", false, false],
  ["기존 실적이 있을 때", true, false],
  ["재조회 권한 오류·통신 실패·빈 결과를 거쳐 복구할 때", false, true],
]) {
  test(`${scenario} 실적 추가·삭제 후에도 저장 전 회사 정보와 평가액을 유지한다`, async t => {
    const saved = basicInformationServer(t, body => ok({ ...basic(), address: body.address, openingDate: body.openingDate }));
    const read = globalThis.fetch;
    const initial = capabilities().industries[0];
    const original = existing ? initial.assessments : [];
    const added = { ...initial.assessments[0], assessmentId: "b", assessmentSubjectName: "추가 실적", amountKrw: "300" };
    let created = false, posts = 0;
    const failures = retry ? ["forbidden", "offline", "empty"] : [];
    const changes = [];
    t.mock.method(globalThis, "fetch", async (url, init = {}) => {
      const { pathname, searchParams } = new URL(url);
      if (pathname === "/api/v1/industries" && searchParams.get("keyword") === "지붕판금")
        return ok({ items: [{ industryId: 8, code: "4991", name: "지붕판금" }], totalCount: 1 });
      if (pathname.endsWith("/construction-capability-assessments")) {
        if (init.method === "POST") { posts++; created = true; return ok(added); }
        const failure = created && failures.shift();
        if (failure === "forbidden") return Response.json({ isSuccess: false }, { status: 403 });
        if (failure === "offline") throw new Error("offline");
        if (failure === "empty") return ok(noAssessments);
        const assessments = created ? [...original, added] : original;
        return ok(assessments.length ? { ...capabilities(), representativeAssessmentId: assessments[0].assessmentId, industries: [{ ...initial, assessments }] } : noAssessments);
      }
      if (pathname.endsWith("/construction-capability-assessments/b") && init.method === "DELETE") {
        created = false;
        return new Response(null, { status: 204 });
      }
      if (init.method === "PATCH") {
        const body = JSON.parse(init.body);
        changes.push(body);
        return ok(pathname.endsWith("/contact-information") ? body : { ...initial.assessments[0], ...body, version: 2 });
      }
      return read(url, init);
    });
    await mounted(t, React.createElement(Controller, { view: "edit" }));
    await editBasicInformation();
    const phone = () => document.querySelector('input[type="tel"]');
    const amounts = () => [...document.querySelectorAll('input[aria-label$="시공능력평가액"]')];
    await inputValue(phone(), "051-888-0000");
    if (existing) await inputValue(amounts()[0], "200");
    await addAssessment();
    if (retry) {
      assert.match(document.body.textContent, /평가 항목은 추가했지만/);
      for (let attempt = 0; attempt < 3; attempt++) {
        assert.equal(button("평가 항목 추가").disabled, true);
        assert.equal(phone().value, "051-888-0000");
        await click(button("추가 결과 다시 확인"));
      }
      assert.ok(!document.querySelector('[role="dialog"]'));
    }
    assert.equal(posts, 1);
    const previous = existing ? ["200"] : [];
    assert.equal(phone().value, "051-888-0000");
    assert.deepEqual(amounts().map(input => input.value), [...previous, "300"]);
    await inputValue(amounts().at(-1), "350");
    await click(button("실적 항목 추가·삭제"));
    const row = [...document.querySelectorAll("li")].find(el => el.textContent.includes("추가 실적"));
    await click(row.querySelector("button"));
    await click(button("평가 항목 삭제"));
    assert.equal(phone().value, "051-888-0000");
    assert.deepEqual(amounts().map(input => input.value), existing ? previous : [""]);
    assert.equal(changes.length + saved.length, 0);
    await click(button("저장하기"));
    assert.equal(saved[0].body.primaryIndustryCode, "1440");
    assert.equal(saved[0].body.address.detailAddress, "테스트로 5");
    assert.equal(saved[0].body.openingDate, "2010-03-15");
    assert.deepEqual(changes[0], { telephoneNumber: "051-888-0000" });
    assert.deepEqual(changes.slice(1).map(body => body.amountKrw), previous);
  });
}

for (const [scenario, failure, saveImmediately] of [
  ["목록 조회가 실패한 상태에서 전화번호만 저장해도 삭제한 항목은 전송하지 않는다", true, true],
  ["목록 조회가 실패하면 삭제한 항목은 화면과 저장에서 제외하고 목록만 재시도한다", true],
  ["같은 번호로 새 실적을 추가해도 삭제한 항목의 입력값을 되살리지 않는다", false],
]) {
  test(`실적 삭제 성공 뒤 ${scenario}`, async t => {
    const contacts = [], writes = [];
    profileServer(t, { contact: body => { contacts.push(body); return ok(body); } });
    const read = globalThis.fetch;
    const industry = capabilities().industries[0];
    const original = industry.assessments[0];
    const replacement = { ...original, assessmentSubjectName: "추가 실적", amountKrw: "300" };
    let item = original, reads = 0;
    t.mock.method(globalThis, "fetch", async (url, init = {}) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/construction-capability-assessments/a")) {
        writes.push(init.method);
        if (init.method === "DELETE") { item = null; return new Response(null, { status: 204 }); }
        return ok(original);
      }
      if (path.endsWith("/construction-capability-assessments")) {
        if (init.method === "POST") { writes.push(init.method); item = replacement; return ok(item); }
        reads++;
        if (failure && reads === 2) throw new Error("offline");
        if (failure && reads === 3) return ok(capabilities());
        return ok(item ? { ...capabilities(), industries: [{ ...industry, assessments: [item] }] } : noAssessments);
      }
      if (path === "/api/v1/industries") return ok({ items: [{ industryId: 8, code: "4991", name: "지붕판금" }], totalCount: 1 });
      return read(url, init);
    });
    await mounted(t, React.createElement(Controller, { view: "edit" }));
    const amounts = () => [...document.querySelectorAll('input[aria-label$="시공능력평가액"]')].map(input => input.value);
    await inputValue(document.querySelector('input[type="tel"]'), "051-888-0000");
    await inputValue(document.querySelector('input[aria-label$="시공능력평가액"]'), "250");
    await clickButtons("실적 항목 추가·삭제", "항목 삭제");
    await click(button("평가 항목 삭제"));
    assert.deepEqual(amounts(), [""]);
    if (saveImmediately) {
      assert.equal(reads, 2);
      assert.match(document.body.textContent, /평가 항목은 삭제했지만/);
    } else if (failure) {
      await click(button("실적 항목 추가·삭제"));
      for (let i = 0; i < 2; i++) {
        assert.match(document.body.textContent, /평가 항목은 삭제했지만/);
        assert.equal(document.querySelectorAll('select[aria-label="추가할 평가 업종"]').length, 0);
        assert.deepEqual(amounts(), [""]);
        await click(button("삭제 결과 다시 확인"));
      }
      assert.equal(reads, 4);
      assert.equal(button("평가 항목 추가").disabled, false);
      await click(button("닫기"));
    } else {
      await addAssessment();
      assert.deepEqual(amounts(), ["300"]);
    }
    await click(button("저장하기"));
    assert.deepEqual(contacts, [{ telephoneNumber: "051-888-0000" }]);
    assert.deepEqual(writes, failure ? ["DELETE"] : ["DELETE", "POST"]);
  });
}

test("모든 출처가 성공하고 다시 읽은 변경 제안이 없으면 최신 상태를 안내한다", async t => {
  companyRefreshServer(t, { report: "SUCCESS", performance: "SUCCESS" });
  await mounted(t, React.createElement(Controller, { view: "detail" }));
  await click(button("최신 정보 불러오기"));
  const toast = [...document.querySelectorAll('[role="status"]')].find(el => el.textContent === "이미 최신 정보로 유지되고 있어요!");
  assert.ok(toast);
  assert.equal(toast.querySelector("img").getAttribute("src"), "/icon/figma/original-exclamation.png");
  assert.equal(document.querySelector('[aria-label="회사 정보 조회 결과"]'), null);
  assert.doesNotMatch(document.body.textContent, /새로운 정보가 있으면/);
});

test("모든 출처가 성공하고 결정한 제안만 남으면 최신 상태를 안내한다", async t => {
  const decided = { ...proposal(2), status: "DECIDED", items: [{ ...proposal(2).items[0], status: "ACCEPTED" }] };
  companyRefreshServer(t, { report: "SUCCESS", performance: "SUCCESS", history: [decided] });
  await mounted(t, React.createElement(Controller, { view: "detail" }));
  await click(button("최신 정보 불러오기"));
  assert.match(document.body.textContent, /이미 최신 정보로 유지되고 있어요!/);
  assert.doesNotMatch(document.body.textContent, /새로운 정보가 있으면/);
});

for (const [reason, options] of [
  ["검토 권한이 없으면", { noReview: true }],
  ["제안이 남아 있으면", { pending: true }],
  ["재조회가 일부 실패하면", { readFailure: true }],
  ["등록 업종 한 단계만 있으면", { respond: run => ok({ ...run, totalSteps: 1, completedSteps: 1, steps: run.steps.filter(step => step.type === "NARA_REGISTERED_INDUSTRIES") }) }],
  ["조달업체 보고서가 중복되고 공공조달 실적이 빠지면", { respond: run => ok({ ...run, steps: [run.steps[0], run.steps[1], run.steps[0]] }) }],
  ["단계 결과가 누락되면", { respond: run => ok({ ...run, steps: run.steps.slice(1) }) }],
  ["실적 자료가 없으면", { performance: "NO_DATA" }],
  ["일부 출처가 실패하면", { report: "PERMANENT_FAILURE" }],
]) {
  test(`갱신 완료 후 ${reason} 최신 상태로 안내하지 않는다`, async t => {
    if (options.noReview) t.mock.method(globalThis.__companySession, "hasPermission", key => key !== "COMPANY_INFORMATION_CHANGE_REVIEW");
    companyRefreshServer(t, { report: "SUCCESS", performance: "SUCCESS", ...options });
    await mounted(t, React.createElement(Controller, { view: "detail" }));
    await click(button("최신 정보 불러오기"));
    assert.doesNotMatch(document.body.textContent, /이미 최신 정보로 유지되고 있어요/);
    if (options.pending) assert.equal(document.querySelector('[role="dialog"] h2').textContent, "업데이트할\n항목을 선택해 주세요!");
  });
}

test("실적이 없더라도 검토 대기 중인 변경사항부터 보여준다", async t => {
  companyRefreshServer(t, { pending: true });
  await mounted(t, React.createElement(Controller, { view: "detail" }));
  await click(button("최신 정보 불러오기"));
  assert.match(document.querySelector('[role="dialog"]').textContent, /업데이트할/);
  assert.doesNotMatch(document.body.textContent, /회사 정보만 먼저/);
});

for (const [reason, options, message] of [
  ["실적 업종과 주력 업종이 모두 없으면", { empty: true, primary: null }, /공공조달 실적: 자료 없음/],
  ["등록 업종도 비어 있으면", { industry: "NO_DATA" }, /등록 업종: 자료 없음/],
  ["조달업체 보고서를 가져오면", { report: "SUCCESS" }, /조달업체 정보: 확인 완료/],
  ["공공조달 실적을 가져오면", { performance: "SUCCESS" }, /공공조달 실적: 확인 완료/],
  ["공공조달 실적 조회가 실패하면", { performance: "PERMANENT_FAILURE" }, /공공조달 실적: 조회 실패/],
  ["회사 정보 재조회에서 일부 요청이 실패하면", { readFailure: true }, /일부 회사 정보를 불러오지 못했어요/],
  ["편집 권한이 없으면", { noEdit: true }, /공공조달 실적: 자료 없음/],
]) {
  test(`${reason} 실적 직접 입력을 제안하지 않는다`, async t => {
    if (options.noEdit) t.mock.method(globalThis.__companySession, "hasPermission", key => key !== "COMPANY_INFORMATION_EDIT");
    companyRefreshServer(t, options);
    await mounted(t, React.createElement(Controller, { view: "detail" }));
    await click(button("최신 정보 불러오기"));
    assert.equal(document.querySelectorAll('[role="dialog"]').length, 0);
    assert.match(document.body.textContent, message);
  });
}

test("completed refresh opens actual pending proposals only after the response is received",async t=>{
 profileServer(t);const baseFetch=globalThis.fetch;let finish,requests=0;
 t.mock.method(globalThis,"fetch",async(url,init)=>new URL(url).pathname.endsWith("/profile-enrichment-runs")?(requests++,await new Promise(resolve=>{finish=resolve})):baseFetch(url,init));
 await mounted(t,React.createElement(Controller,{view:"detail"}));await click(button("최신 정보 불러오기"));
 assert.equal(requests,1);assert.match(document.body.textContent,/최신 정보를 불러오는중/);assert.equal(document.querySelector('[role="dialog"]'),null);
 await act(async()=>finish(ok({id:"run",status:"COMPLETED",totalSteps:1,completedSteps:1,steps:[{type:"NARA_REGISTERED_INDUSTRIES",status:"SUCCESS"}]})));await settle();
 assert.doesNotMatch(document.body.textContent,/불러오는중/);assert.match(document.querySelector('[role="dialog"]').textContent,/업데이트할/);
 assert.match(document.querySelector('[role="dialog"]').textContent,/기본 실적/);assert.equal(document.querySelector('input[type="checkbox"]').checked,false);
});

test("failed refresh removes the loading overlay without reporting an update",async t=>{
 profileServer(t);const baseFetch=globalThis.fetch;
 t.mock.method(globalThis,"fetch",async(url,init)=>new URL(url).pathname.endsWith("/profile-enrichment-runs")?Response.json({isSuccess:false},{status:503}):baseFetch(url,init));
 await mounted(t,React.createElement(Controller,{view:"detail"}));await click(button("최신 정보 불러오기"));
 assert.doesNotMatch(document.body.textContent,/불러오는중|정보가 새롭게 업데이트되었어요/);
 assert.match(document.body.textContent,/최근 정보를 확인하지 못했어요/);assert.equal(document.querySelector('[role="dialog"]'),null);
 assert.equal(button("최신 정보 불러오기").disabled,false);
});

test("proposal failure keeps consent, blocks dismiss and duplicate submission, then retries the same version",async t=>{
 const writes=[];let finish;
 profileServer(t,{decision:body=>{writes.push(body);return writes.length===1?new Promise(resolve=>{finish=resolve}):ok({proposal:proposal(2)})}});
 await mounted(t,React.createElement(Controller,{view:"detail"}));await click(button("새로 확인된 회사 정보"));await click(document.querySelector('input[type="checkbox"]'));
 await click(button("선택한 정보 업데이트"));assert.equal(writes.length,1);assert.equal(document.querySelector('input[type="checkbox"]').disabled,true);
 await click(button("닫기"));assert.ok(document.querySelector('[role="dialog"]'));await click(button("선택한 정보 업데이트"));assert.equal(writes.length,1);
 await act(async()=>finish(Response.json({isSuccess:false,code:"INTERNAL_SERVER_ERROR"},{status:503})));await settle();
 assert.equal(document.querySelector('input[type="checkbox"]').checked,true);assert.equal(document.querySelector('input[type="checkbox"]').disabled,false);
 assert.match(document.querySelector('[role="alert"]').textContent,/선택한 항목을 유지/);assert.doesNotMatch(document.body.textContent,/INTERNAL_SERVER_ERROR/);
 await click(button("선택한 정보 업데이트"));assert.deepEqual(writes[1],writes[0]);assert.equal(document.querySelector('[role="dialog"]'),null);
 assert.match(document.body.textContent,/정보가 새롭게 업데이트되었어요/);
});

test("partly successful proposal batch retries only the failed proposal even when item IDs overlap",async t=>{
 const profile=data();profile.proposals=[{...proposal(1),proposalId:"p1"},{...proposal(1),proposalId:"p2"}];
 const writes=[],completed=[];let failed=false;
 await mounted(t,React.createElement(Screen,{data:profile,view:"detail",onDecisionsComplete:decision=>completed.push(decision),onDecide:async(p,ids)=>{writes.push({proposalId:p.proposalId,ids});if(p.proposalId==="p2"&&!failed){failed=true;throw new Error("network failed")}}}));
 await click(button("새로 확인된 회사 정보"));for(const input of document.querySelectorAll('input[type="checkbox"]'))await click(input);
 await click(button("선택한 정보 업데이트"));
 assert.deepEqual([...document.querySelectorAll('input[type="checkbox"]')].map(input=>input.checked),[false,true]);
 assert.deepEqual(completed,[]);
 await click(button("선택한 정보 업데이트"));
 assert.deepEqual(writes,[{proposalId:"p1",ids:["i"]},{proposalId:"p2",ids:["i"]},{proposalId:"p2",ids:["i"]}]);assert.equal(document.querySelector('[role="dialog"]'),null);
 assert.deepEqual(completed,["ACCEPT"]);
});

test("missing proposal list after refresh does not open stale proposals as a fresh result",async t=>{
 profileServer(t);const baseFetch=globalThis.fetch;let refreshed=false;
 t.mock.method(globalThis,"fetch",async(url,init)=>{
  const path=new URL(url).pathname;
  if(path.endsWith("/profile-enrichment-runs")){refreshed=true;return ok({id:"run",status:"COMPLETED",totalSteps:1,completedSteps:1,steps:[{type:"NARA_REGISTERED_INDUSTRIES",status:"SUCCESS"}]})}
  if(refreshed&&path.endsWith("profile-change-proposals"))return Response.json({isSuccess:false},{status:503});
  return baseFetch(url,init);
 });
 await mounted(t,React.createElement(Controller,{view:"detail"}));await click(button("최신 정보 불러오기"));
 assert.equal(document.querySelector('[role="dialog"]'),null);assert.match(document.body.textContent,/일부 회사 정보를 불러오지 못했어요/);
 assert.doesNotMatch(document.body.textContent,/이미 최신 정보로 유지되고 있어요/);
 assert.ok(button("새로 확인된 회사 정보"));
 await click(button("다시 불러오기"));
 await click(button("새로 확인된 회사 정보"));assert.match(document.querySelector('[role="dialog"]').textContent,/기본 실적/);
});

test("acknowledged decision survives failed profile reads and recovery never resubmits it",async t=>{
 let committed=false,failReads=true,writes=0;
 const accepted={...proposal(2),status:"DECIDED",items:proposal(2).items.map(item=>({...item,status:"ACCEPTED"}))};
 profileServer(t,{decision:()=>{committed=true;writes++;return ok({proposal:accepted,conflictReason:null})}});
 const baseFetch=globalThis.fetch;
 t.mock.method(globalThis,"fetch",async(url,init)=>{
  const path=new URL(url).pathname;
  if(committed&&failReads&&(path.endsWith("/companies/77")||path.endsWith("profile-change-proposals")))return Response.json({isSuccess:false},{status:503});
  if(committed&&path.endsWith("profile-change-proposals"))return ok({items:[accepted],page:0,size:2,totalPages:1,totalElements:1});
  return baseFetch(url,init);
 });
 await mounted(t,React.createElement(Controller,{view:"detail"}));await click(button("새로 확인된 회사 정보"));await click(document.querySelector('input[type="checkbox"]'));await click(button("선택한 정보 업데이트"));
 assert.equal(document.querySelector('[role="dialog"]'),null);assert.match(document.body.textContent,/결정은 저장했지만 일부 최신 정보를 불러오지 못했어요/);
 assert.doesNotMatch(document.body.textContent,/새로 확인된 회사 정보|정보가 새롭게 업데이트되었어요/);assert.equal(writes,1);
 failReads=false;await click(button("다시 불러오기"));assert.equal(writes,1);assert.doesNotMatch(document.body.textContent,/새로 확인된 회사 정보|결정은 저장했지만/);
});

function replacementResult(changes = {}) {
  return { documentId:"d", versionId:"v2", status:"VERIFIED", current:true, extractedFields: {
    companyName:"새 서류 회사", businessAddress:"대전광역시 대덕구", openingDate:"20250103",
    businessNumber:"1234567890", representativeName:"예시대표",
  }, ...changes };
}

async function replacementDialog(t, fromList = true) {
  const { ReplacementReview } = await vite.ssrLoadModule("/src/features/company-documents/replacement-review.tsx");
  const finished = [], uploads = [];
  await mounted(t, React.createElement(ReplacementReview, {
    documentId:"d", versionId:"v2", fromList, onFinish: value=>finished.push(value), onReupload: value=>uploads.push(value),
  }));
  return { finished, uploads };
}

test("교체 서류는 판독 중에 완료하지 않고, 새 판본 인증 후 회사·개업일 확인과 다음 동작을 제공한다", async t => {
  let pending=true, poll;
  t.mock.method(window, "setTimeout", (callback, ms) => { assert.equal(ms,1000); poll=callback; return 1; });
  t.mock.method(globalThis,"fetch",async url => new URL(url).pathname.endsWith("/companies/77")
    ? ok(basic()) : ok(pending ? replacementResult({status:"OCR_PROCESSING",current:false}) : replacementResult()));
  const {finished}=await replacementDialog(t);
  assert.match(document.body.textContent,/테스트 회사 회사 정보 확인 중/);
  assert.deepEqual(finished,[]);
  pending=false;
  await act(async()=>{await poll()});
  assert.match(document.body.textContent,/새 서류 회사/);
  assert.match(document.body.textContent,/2025.01/);
  assert.match(document.body.textContent,/지붕판금/);
  assert.deepEqual(finished,[]);
  await click(button("다음"));
  assert.deepEqual(finished,[true]);
});

test("서류 상세에서 판독 상태 재조회만으로 복구하고 승인된 새 판본을 다음 교체 기준으로 쓴다", async t => {
  let read=0;
  t.mock.method(globalThis,"fetch",async url => {
    const path=new URL(url).pathname;
    if(path.endsWith("/companies/77"))return ok(basic());
    if(++read===1)throw new Error("조회 실패");
    return ok(replacementResult());
  });
  const {finished, uploads}=await replacementDialog(t,false);
  await click(button("상태 다시 확인"));
  await click(button("다시 업로드하기"));
  assert.deepEqual([read,finished,uploads],[2,[],["v2"]]);
});

test("다른 판본의 결과를 표시하거나 성공 처리하지 않는다", async t => {
  t.mock.method(globalThis,"fetch",async url => ok(new URL(url).pathname.endsWith("/companies/77") ? basic() : replacementResult({versionId:"v3"})));
  const {finished}=await replacementDialog(t);
  assert.match(document.body.textContent,/서류 상태가 변경/);
  assert.doesNotMatch(document.body.textContent,/새 서류 회사/);
  await click(button("닫기"));
  assert.deepEqual(finished,[false]);
});

test("판독 실패한 판본은 활성화하지 않고 재첨부하며 회사 조회 권한이 없으면 회사 API를 호출하지 않는다", async t => {
  t.mock.method(globalThis.__companySession,"hasPermission",()=>false);
  const reads=[];
  t.mock.method(globalThis,"fetch",async url=>{
    reads.push(new URL(url).pathname);
    return ok(replacementResult({status:"REUPLOAD_REQUIRED",current:false}));
  });
  const {finished,uploads}=await replacementDialog(t);
  assert.match(document.body.textContent,/서류 정보를 불러오지 못했어요/);
  await click(button("다시 업로드하기"));
  assert.deepEqual([finished,uploads,reads],[[],[undefined],["/api/v1/company-documents/d"]]);
});

test("서류함 목록과 상세·버전기록에 같은 한국 날짜를 연월일 점 표기로 표시한다", async () => {
  const { formatCompanyDocumentDate } = await vite.ssrLoadModule("/src/features/company-documents/company-document-presentation.ts");
  assert.equal(formatCompanyDocumentDate("2024-03-14T15:00:00Z"), "2024.03.15");
  assert.equal(formatCompanyDocumentDate(null), "미제공");
});

test("만료일이 없는 서류의 유효기간은 무기한으로 표시한다", async () => {
  const { companyDocumentValidityLabel } = await vite.ssrLoadModule("/src/features/company-documents/company-document-presentation.ts");
  assert.equal(companyDocumentValidityLabel(null, null), "무기한");
  assert.equal(companyDocumentValidityLabel("2024-03-15", "2026-03-14"), "2024-03-15 ~ 2026-03-14");
});

async function selectReplacement(name) {
  const input = document.querySelector('input[type="file"]');
  Object.defineProperty(input, "files", { value: [new File(["자료"], name, { type: "application/pdf" })] });
  await act(async () => input.dispatchEvent(new window.Event("change", { bubbles: true })));
}

async function uploadReplacement(name) {
  await selectReplacement(name);
  await click(button("업로드하기"));
  for (let i = 0; i < 50 && document.querySelector('input[type="file"]'); i++) await settle();
}

for (const surface of ["목록", "상세"]) {
  test(surface + "에서 서류를 연속 교체하면 마지막 성공 안내를 5초 뒤 닫는다", async t => {
    const { CompanyDocumentBox } = await vite.ssrLoadModule("/src/features/company-documents/company-document-box.tsx");
    let current = replacementResult({ versionId: "v1", documentType: "BUSINESS_REGISTRATION" });
    t.mock.method(globalThis, "fetch", async (url, init = {}) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/companies/77")) return ok(basic());
      if (path.endsWith("/versions") && init.method === "POST") {
        current = { ...current, versionId: current.versionId === "v1" ? "v2" : "v3" };
        return ok({ ...current, upload: { url: "https://example.invalid/upload", method: "PUT" } });
      }
      if (path.endsWith("/access-tickets")) return ok({ url: "https://objects.test/preview" });
      if (init.method === "PUT" || path.endsWith("/upload-completions")) return ok({});
      if (path.endsWith("/documents")) return ok({ content: [current], totalPages: 1 });
      return ok(path.endsWith("/versions") ? [current] : current);
    });
    await mounted(t, surface === "목록" ? React.createElement(CompanyDocumentBox) : React.createElement(Detail, { documentId: "d" }));
    await click(button("다시 업로드"));
    await click(button("다시 업로드하기"));
    await uploadReplacement("교체.pdf");
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await act(async () => button("다음").click());
    const notice = /서류가 업데이트되었어요!/;
    assert.match(document.body.textContent, notice);
    await act(async () => t.mock.timers.tick(3000));
    assert.match(document.body.textContent, notice);
    await click(button("다시 업로드"));
    await click(button("다시 업로드하기"));
    await uploadReplacement("두번째교체.pdf");
    await click(button("다음"));
    assert.match(document.body.textContent, notice);
    await act(async () => t.mock.timers.tick(4999));
    assert.match(document.body.textContent, notice);
    await act(async () => t.mock.timers.tick(1));
    assert.doesNotMatch(document.body.textContent, notice);
  });

  test(surface + "에서 닫은 뒤 판본을 다시 읽는 동안 교체를 막고 최신 판본으로 요청한다", async t => {
    const { CompanyDocumentBox } = await vite.ssrLoadModule("/src/features/company-documents/company-document-box.tsx");
    const list = surface === "목록";
    const replaced = [];
    let poll, refresh;
    t.mock.method(window, "setTimeout", callback => { poll = callback; return 1; });
    t.mock.method(globalThis, "fetch", async (url, init = {}) => {
      const path = new URL(url).pathname;
      if (path.endsWith("/companies/77")) return ok(basic());
      if (path.endsWith("/versions") && init.method === "POST") {
        replaced.push(JSON.parse(init.body).replacesVersionId);
        return ok({ documentId:"d", versionId:"v" + (replaced.length + 1), upload:{ url:"https://example.invalid/upload", method:"PUT" } });
      }
      if (path.endsWith("/access-tickets")) return ok({ url:"https://objects.test/preview" });
      if (init.method === "PUT" || path.endsWith("/upload-completions")) return ok({});
      const current = replacementResult({ versionId:"v" + (replaced.length + 1), documentType:"BUSINESS_REGISTRATION", extractedFields:null });
      if (path.endsWith("/documents") || path.endsWith("/versions")) {
        const page = list ? { content:[current], totalPages:1 } : [current];
        if (!replaced.length) return ok(page);
        return new Promise(resolve => { refresh = success => resolve(success ? ok(page) : Response.json({}, {status:503})); });
      }
      if (list && !poll) return ok(replacementResult({status:"OCR_PROCESSING", current:false}));
      return ok(current);
    });
    await mounted(t, list ? React.createElement(CompanyDocumentBox) : React.createElement(Detail, { documentId:"d" }));
    await click(button("다시 업로드"));
    await click(button("다시 업로드하기"));
    await uploadReplacement("첫교체.pdf");
    if (list) {
      await click(button("닫기"));
      await act(async () => poll());
      assert.match(document.body.textContent, /상태를 확인하지 못했어요/);
    }
    await click(button("닫기"));
    const canReplace = () => [...document.querySelectorAll("button:enabled, a")].some(el => el.textContent === "다시 업로드");
    assert.equal(typeof refresh, "function");
    assert.equal(canReplace(), false);
    if (list) {
      await act(async () => refresh(false));
      await click(button("다시 불러오기"));
      assert.equal(canReplace(), false);
    }
    await act(async () => refresh(true));
    await click(button("다시 업로드"));
    await click(button("다시 업로드하기"));
    await uploadReplacement("두번째교체.pdf");
    assert.deepEqual(replaced, ["v1", "v2"]);
  });
}

test("목록에서 판독을 마치면 다른 서류의 첨부 파일을 유지하고 갱신한 판본만 다시 교체한다", async t => {
  const { CompanyDocumentBox } = await vite.ssrLoadModule("/src/features/company-documents/company-document-box.tsx");
  const first = replacementResult({ versionId:"v1", documentType:"BUSINESS_REGISTRATION" });
  const other = { ...first, documentId:"other", versionId:"other-1" };
  const replaced = [];
  let poll, refresh, verified = false;
  t.mock.method(window, "setTimeout", callback => { poll = callback; return 1; });
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/companies/77")) return ok(basic());
    if (path.endsWith("/documents")) {
      if (!verified) return ok({ content:[first, other], totalPages:1 });
      return new Promise(resolve => { refresh = () => resolve(ok({ content:[other, { ...first, versionId:"v2" }], totalPages:1 })); });
    }
    if (path.endsWith("/versions")) {
      replaced.push(JSON.parse(init.body).replacesVersionId);
      return ok({ documentId:"d", versionId:"v" + (replaced.length + 1), upload:{ url:"https://example.invalid/upload", method:"PUT" } });
    }
    if (init.method === "PUT" || path.endsWith("/upload-completions")) return ok({});
    return ok(verified ? replacementResult() : replacementResult({ status:"OCR_PROCESSING", current:false }));
  });
  await mounted(t, React.createElement(CompanyDocumentBox));
  const replace = id => document.querySelector('a[href$="/documents/' + id + '"]').parentElement.querySelector("button");
  await click(replace("d"));
  await click(button("다시 업로드하기"));
  await uploadReplacement("인증대기.pdf");
  await click(button("닫기"));
  await click(replace("other"));
  await click(button("다시 업로드하기"));
  await selectReplacement("선택유지.pdf");
  const dialog = document.querySelector('[role="dialog"]');
  assert.match(dialog.textContent, /선택유지.pdf/);
  verified = true;
  await act(async () => poll());
  assert.equal(typeof refresh, "function");
  assert.equal(dialog.isConnected, true);
  assert.equal(replace("d").disabled, true);
  await act(async () => refresh());
  assert.equal(dialog.isConnected, true);
  assert.match(dialog.textContent, /선택유지.pdf/);
  assert.equal(button("업로드하기").disabled, false);
  await click(button("닫기"));
  await click(replace("d"));
  await click(button("다시 업로드하기"));
  await uploadReplacement("다음교체.pdf");
  assert.deepEqual(replaced, ["v1", "v2"]);
});

async function replacementActions(t, { failure, pending = false, failOnce = false, unavailable = null } = {}) {
  const { DocumentActions } = await vite.ssrLoadModule("/src/features/company-documents/document-actions.tsx");
  const changed = [], replaced = [];
  let poll;
  t.mock.method(window, "setTimeout", callback => { poll = callback; return 1; });
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/companies/77")) return ok(basic());
    if (path.endsWith("/versions")) {
      replaced.push(JSON.parse(init.body).replacesVersionId);
      return ok({ documentId: "d", versionId: "v" + (replaced.length + 1), upload: { url: "https://example.invalid/upload", method: "PUT" } });
    }
    if (init.method === "PUT" || path.endsWith("/upload-completions")) return ok({});
    if (unavailable === "장기 조회 실패" && !pending) throw new Error("조회 실패");
    if (unavailable === "판독 정보 없음" && !pending) return ok(replacementResult({ extractedFields: null }));
    if (failOnce && !pending) { failOnce = false; throw new Error("상태 조회 실패"); }
    const versionId = "v" + (replaced.length + 1);
    if (pending) return ok(replacementResult({ versionId, status: "OCR_PROCESSING", current: false }));
    return ok(replacementResult({ versionId, current: !failure, ...failure }));
  });
  await mounted(t, React.createElement(DocumentActions, {
    documentId: "d", versionId: "v1", replacesVersionId: "v1", verified: true, replaceOnly: pending, onChanged: value => changed.push(value),
  }));
  await click(button("다시 업로드"));
  await click(button("다시 업로드하기"));
  return { upload: uploadReplacement, changed, replaced, finishScan: async () => {
    pending = false;
    await act(async () => poll());
  } };
}

test("교체 판독 성공 후 재첨부는 방금 인증된 판본을 교체하고, 재첨부 취소 시 최신 판본을 반영한다", async t => {
  const { upload, changed, replaced } = await replacementActions(t);
  await upload("첫교체.pdf");
  await click(button("다시 업로드하기"));
  await upload("두번째교체.pdf");
  assert.deepEqual(replaced, ["v1", "v2"]);
  await click(button("다시 업로드하기"));
  await click(button("닫기"));
  assert.deepEqual(changed, [true]);
});

test("판독 실패 후 재첨부를 취소하면 성공 안내 없이 실패한 판본까지 다시 조회한다", async t => {
  const { upload, changed } = await replacementActions(t, { failure: { status: "REUPLOAD_REQUIRED" } });
  await upload("판독불가.pdf");
  await click(button("다시 업로드하기"));
  await click(button("닫기"));
  assert.deepEqual(changed, [false]);
});

test("목록에서 판독 대기를 닫아도 새 판본이 인증될 때까지 조회한다", async t => {
  const { upload, changed, finishScan } = await replacementActions(t, { pending: true });
  await upload("대기.pdf");
  const dialog = document.querySelector('[role="dialog"]');
  await act(async () => dialog.parentElement.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true })));
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.deepEqual(changed, []);
  assert.equal(button("확인 중…").disabled, true);
  await finishScan();
  assert.deepEqual(changed, [true]);
  assert.equal(button("다시 업로드").disabled, false);
  assert.equal(document.querySelector('[role="dialog"]'), null);
});

for (const [failure, message, reupload] of [
  [{ status: "REUPLOAD_REQUIRED" }, "정확한 사업자등록증명서 파일을 다시 첨부", true],
  [{ status: "OCR_FAILED" }, "정확한 사업자등록증명서 파일을 다시 첨부", true],
  [{ status: "VERIFICATION_REJECTED", failureCode: "BUSINESS_NOT_ACTIVE" }, "국세청에 휴업 또는 폐업으로 등록되어 있어요", true],
  [{ status: "VERIFICATION_REJECTED", failureCode: "NTS_AUTHENTICITY_MISMATCH" }, "정확한 사업자등록증명서 파일을 다시 첨부", true],
  [{ status: "OCR_FAILED", canRetry: true }, "서류 상세에서 같은 파일로 다시 확인", false],
  [{ versionId: "v3" }, "최신 서류와 버전기록을 확인", false],
]) {
  test("목록에서 대기 창을 닫아도 결과를 행에 표시한다 " + JSON.stringify(failure), async t => {
    const { upload, changed, finishScan, replaced } = await replacementActions(t, { pending: true, failure });
    await upload("대기.pdf");
    await click(button("닫기"));
    await finishScan();
    assert.deepEqual(changed, []);
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.ok(document.querySelector('[role="alert"]').textContent.includes(message));
    assert.equal(document.body.textContent.includes("다시 업로드하기"), reupload);
    if (reupload) {
      await click(button("다시 업로드하기"));
      await upload("다른파일.pdf");
      assert.deepEqual(replaced, ["v1", "v1"]);
      assert.match(document.body.textContent, failure.failureCode === "BUSINESS_NOT_ACTIVE" ? /휴업하거나 폐업한 사업자예요/ : /서류 정보를 불러오지 못했어요/);
    }
    await click(button("닫기"));
    assert.deepEqual(changed, [false]);
  });
}

test("목록에서 대기 창을 닫은 뒤 조회가 실패하면 같은 판본의 상태만 다시 확인한다", async t => {
  const { upload, changed, finishScan, replaced } = await replacementActions(t, { pending: true, failOnce: true });
  await upload("일시실패.pdf");
  await click(button("닫기"));
  await finishScan();
  assert.deepEqual(changed, []);
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.match(document.body.textContent, /상태를 확인하지 못했어요/);
  await click(button("상태 다시 확인"));
  assert.deepEqual(changed, [true]);
  assert.deepEqual(replaced, ["v1"]);
  assert.equal(button("다시 업로드").disabled, false);
});

for (const unavailable of ["판독 정보 없음", "장기 조회 실패"]) {
  test("목록에서 판독 확인을 마치고 다시 교체할 수 있다 " + unavailable, async t => {
    const { upload, changed, finishScan, replaced } = await replacementActions(t, { pending: true, unavailable });
    await upload("대기.pdf");
    await click(button("닫기"));
    await finishScan();
    await click(button("상태 다시 확인"));
    assert.deepEqual(changed, []);
    await click(button("닫기"));
    assert.deepEqual(changed, [false]);
    assert.doesNotMatch(document.body.textContent, /상태를 확인하지 못했어요/);
    await click(button("다시 업로드"));
    await click(button("다시 업로드하기"));
    assert.ok(document.querySelector('input[type="file"]'));
    assert.deepEqual(replaced, ["v1"]);
  });
}

test("서류함 회사정보 미리보기에서 최초 등록은 실적 확인으로, 교체는 서류함으로 돌아간다", async t => {
  const { FigmaDocuments } = await vite.ssrLoadModule("/src/features/reference-preview/figma-documents.tsx");
  const { PreviewProvider } = await vite.ssrLoadModule("/src/features/reference-preview/preview-provider.tsx");
  const scene = frameId => React.createElement(PreviewProvider, { initialAlerts: [], initialProfile: data() },
    React.createElement(FigmaDocuments, { key: frameId, frameId }));
  const root = await mounted(t, scene("3135:75991"));
  await click(button("다음"));
  assert.match(document.body.textContent, /실적이/);
  assert.doesNotMatch(document.body.textContent, /서류가 업데이트/);
  await act(async () => root.render(scene("3135:82974")));
  await click(button("다음"));
  assert.match(document.body.textContent, /서류가 업데이트되었어요!/);
  assert.equal(document.querySelector('[role="dialog"]'), null);
});

test("등록 후 24시간이 지나기 전에도 한국 날짜가 바뀌면 최근활동의 날짜를 갱신한다", async () => {
  const { registrationActivity } = await vite.ssrLoadModule("/src/features/company-documents/document-history.tsx");
  const now = Date.parse("2026-01-01T09:00:00+09:00");
  assert.equal(registrationActivity("2025-12-31T14:59:59Z", now).label, "1일 전");
  assert.equal(registrationActivity("2025-12-31T15:00:00Z", now).label, "오늘");
  assert.equal(registrationActivity("2025-12-25T23:00:00+09:00", now).label, "1주 전");
  assert.equal(registrationActivity("2026-01-01T09:00:01+09:00", now), null);
});

test("서류 등록 시각과 버전 목록으로 이력을 표시하고 다른 판본의 원본을 연다", async t => {
  const versions = [4, 3, 2, 1].map(n => ({
    versionId: "v" + n, versionNumber: n, current: n === 4, filename: "문서" + n + ".pdf",
    uploadedAt: "2024-03-1" + n + "T15:00:00Z", modifiedAt: "2024-03-1" + n + "T15:10:00Z",
    status: n === 4 ? "VERIFIED" : "REPLACED",
  }));
  const tickets = [];
  t.mock.method(globalThis, "fetch", async url => {
    const path = new URL(url).pathname;
    if (path.endsWith("/versions")) return ok(versions);
    if (path.endsWith("/access-tickets")) {
      tickets.push(path);
      return ok({ url: "https://objects.test" + path });
    }
    return ok({ ...versions[0], documentId: "d" });
  });
  await mounted(t, React.createElement(Detail, { documentId: "d" }));
  assert.match(document.body.textContent, /서류가 등록되었습니다\./);
  assert.equal(document.querySelector("aside time").dateTime, versions[0].uploadedAt);
  assert.match(document.body.textContent, /v4 \(현재\)/);
  assert.doesNotMatch(document.body.textContent, /v1 · 교체됨/);
  await click(button("전체 기록 보기"));
  await click(button("v1 · 교체됨"));
  assert.deepEqual(tickets, ["v4", "v1"].map(id => "/api/v1/company-documents/d/versions/" + id + "/access-tickets"));
  assert.match(document.querySelector("[data-preview-url]").dataset.previewUrl, /versions\/v1\//);
  await click(button("접기"));
  assert.doesNotMatch(document.body.textContent, /v1 · 교체됨/);
});

test("서류 등록 시각을 확인할 수 없으면 등록 활동을 만들지 않는다", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    const path = new URL(url).pathname;
    if (path.endsWith("/versions")) return ok([]);
    if (path.endsWith("/access-tickets")) return ok({ url: "https://objects.test/current" });
    return ok(replacementResult({ uploadedAt: "잘못된 날짜" }));
  });
  await mounted(t, React.createElement(Detail, { documentId: "d" }));
  assert.doesNotMatch(document.body.textContent, /서류가 등록되었습니다\.|전체 기록 보기/);
});

for (const fromList of [true, false]) {
  test((fromList ? "목록" : "상세") + "의 교체 안내를 취소하면 유지되고 재진입하면 시안 문구가 보인다", async t => {
    const { DocumentActions } = await vite.ssrLoadModule("/src/features/company-documents/document-actions.tsx");
    const calls = [];
    t.mock.method(globalThis, "fetch", async url => { calls.push(url); return ok({}); });
    await mounted(t, React.createElement(DocumentActions, {
      documentId: "d", versionId: "v1", replacesVersionId: "v1", verified: true, replaceOnly: fromList,
    }));
    await click(button("다시 업로드"));
    await click(button("유지하기"));
    assert.equal(document.querySelector('[role="dialog"]'), null);
    await click(button("다시 업로드"));
    await click(button("다시 업로드하기"));
    const content = document.querySelector('[role="dialog"]').textContent;
    assert.ok(content.includes(fromList ? "명서를 올려 주세요." : "명서를 올려주세요."));
    assert.match(content, /파일을 여기에 드롭하거나클릭하여 선택해 주세요!/);
    assert.equal(button("업로드하기").disabled, true);
    await click(button("닫기"));
    assert.deepEqual(calls, []);
  });
}

test("서류함 상세 미리보기에서 교체 파일을 골라도 취소하면 기존 서류와 현재 판본을 유지한다", async t => {
  const { FigmaDocuments } = await vite.ssrLoadModule("/src/features/reference-preview/figma-documents.tsx");
  const { PreviewProvider } = await vite.ssrLoadModule("/src/features/reference-preview/preview-provider.tsx");
  await mounted(t, React.createElement(PreviewProvider, { initialAlerts: [], initialProfile: data() },
    React.createElement(FigmaDocuments, { frameId: "3135:75782" })));
  await click(button("다시 업로드"));
  await click(button("다시 업로드하기"));
  await selectReplacement("교체.pdf");
  await click(button("닫기"));
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(document.querySelectorAll("[data-preview-url]").length, 0);
  assert.match(document.body.textContent, /Business Registration Certificate/);
  assert.match(document.body.textContent, /v0 \(현재\)/);
  assert.doesNotMatch(document.body.textContent, /교체\.pdf|전체 기록 보기|서류가 업데이트/);
});

const industryInput = () => document.querySelector('input[aria-label="주력업종 검색"]');
const industryOptions = () => [...document.querySelectorAll('[aria-label="업종 대분류"] [role="option"]')];
const industryResults = () => document.querySelector('[aria-label="업종 검색 결과"]');
async function industryKey(key, options = {}) {
  const event = new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
  await act(async () => industryInput().dispatchEvent(event));
  return event;
}

test("주력업종의 여덟 분류는 실제 검색 결과 안에서만 고르고 나머지는 기타에서 찾는다", async t => {
  const items = [
    ["1001", "토목공사업", "GENERAL_CONSTRUCTION"],
    ["1002", "금속구조물공사업", "SPECIALTY_CONSTRUCTION"],
    ["1003", "전기공사업", "ELECTRIC_COMM_FIRE"],
    ["1004", "정보통신공사업", "ELECTRIC_COMM_FIRE"],
    ["1005", "소방시설공사업", "ELECTRIC_COMM_FIRE"],
    ["1006", "문화재수리업", "FOREST_LANDSCAPE_HERITAGE"],
    ["1007", "조경업", "FOREST_LANDSCAPE_HERITAGE"],
    ["1008", "전기제품판매업"],
    ["4991", "지붕판금", "SPECIALTY_CONSTRUCTION", "GENERAL_CONSTRUCTION"],
  ].map(([code, name, ...categoryCodes]) => ({ code, name, categoryCodes }));
  items.push({ code: "preview-0", name: "금속창호∙지붕∙건축물조립공사업" });
  const queries = [];
  await mounted(t, React.createElement(Screen, {
    data: data(), view: "edit", onSearchIndustries: async keyword => { queries.push(keyword); return items; },
  }));
  const labels = ["전체", "종합", "전문", "전기", "통신", "소방", "문화재", "기타"];
  await act(async () => industryInput().focus());
  assert.deepEqual(industryOptions().map(o => o.textContent), labels);
  assert.deepEqual(queries, []);
  const expected = [items, [items[0], items[8]], [items[1], items[8]], [items[2]], [items[3]], [items[4]], [items[5]], [items[6], items[7], items[9]]];
  for (const [index, matches] of expected.entries()) {
    await click(industryOptions()[index]);
    assert.deepEqual([...industryResults().querySelectorAll("li span")].map(row => row.textContent),
      matches.map(item => `${item.name} (${item.code})`));
    if (index === 1) assert.equal(button("추가됨").disabled, true);
    await click(industryInput());
    assert.equal(industryOptions().find(item => item.getAttribute("aria-selected") === "true").textContent, labels[index]);
  }
  await click(industryOptions()[3]);
  await click(button("전기공사업 추가"));
  assert.equal(button("전기공사업 대표 업종으로 지정").getAttribute("aria-pressed"), "false");
  assert.equal(industryResults(), null);
  assert.deepEqual(queries, Array(9).fill(""));
});

test("주력업종 메뉴는 키보드로 선택하고 한글 조합 중에는 검색하지 않으며 늦은 분류 응답을 버린다", async t => {
  let finish;
  const queries = [];
  await mounted(t, React.createElement(Screen, {
    data: data(), view: "edit", onSearchIndustries: async keyword => {
      queries.push(keyword);
      if (!keyword) return new Promise(resolve => { finish = resolve; });
      return [{ name: "정보통신공사업", code: "1004", categoryCodes: ["ELECTRIC_COMM_FIRE"] }];
    },
  }));
  const input = industryInput();
  await act(async () => input.focus());
  await industryKey("Escape");
  assert.equal(input.getAttribute("aria-expanded"), "false");
  await click(input);
  await act(async () => input.blur());
  assert.equal(industryOptions().length, 0);
  await act(async () => input.focus());
  await industryKey("ArrowDown");
  assert.equal(document.getElementById(input.getAttribute("aria-activedescendant")).textContent, "종합");
  await industryKey("Enter");
  await industryKey("Enter", { repeat: true });
  assert.equal(industryOptions().length, 0);
  assert.match(document.body.textContent, /검색 중/);
  await inputValue(input, " 통신 ");
  await industryKey("Enter", { isComposing: true });
  assert.deepEqual(queries, [""]);
  await industryKey("Enter");
  assert.deepEqual(queries, ["", "통신"]);
  await act(async () => finish([{ name: "토목공사업", code: "1001", categoryCodes: ["GENERAL_CONSTRUCTION"] }]));
  assert.match(industryResults().textContent, /정보통신공사업/);
  assert.doesNotMatch(industryResults().textContent, /토목공사업/);
});

test("주력업종 검색 중에는 Enter 중복 입력을 무시하고 완료 후 새로 누르면 다시 검색한다", async t => {
  const queries = [];
  let finish;
  await mounted(t, React.createElement(Screen, {
    data: data(), view: "edit", onSearchIndustries: async keyword => {
      queries.push(keyword);
      if (queries.length === 1) await new Promise(resolve => { finish = resolve; });
      return [{ name: "건축공사업", code: "1001", categoryCodes: ["GENERAL_CONSTRUCTION"] }];
    },
  }));
  await inputValue(industryInput(), "건축");
  await industryKey("Enter");
  assert.ok((await industryKey("Enter")).defaultPrevented);
  assert.deepEqual(queries, ["건축"]);
  await act(async () => finish());
  assert.match(industryResults().textContent, /건축공사업/);
  assert.ok((await industryKey("Enter", { repeat: true })).defaultPrevented);
  assert.deepEqual(queries, ["건축"]);
  await industryKey("Enter");
  assert.deepEqual(queries, ["건축", "건축"]);
});

test("주력업종 검색 실패 뒤 재시도하고 비어 있는 분류에서 다른 분류를 고를 수 있다", async t => {
  let attempts = 0;
  await mounted(t, React.createElement(Screen, {
    data: data(), view: "edit", onSearchIndustries: async () => {
      if (!attempts++) throw new Error("조회 실패");
      return [{ name: "토목공사업", code: "1001", categoryCodes: ["GENERAL_CONSTRUCTION"] }];
    },
  }));
  await click(industryInput());
  await click(industryOptions()[2]);
  assert.match(document.body.textContent, /업종을 검색하지 못했어요/);
  await click(button("다시 시도"));
  assert.match(industryResults().textContent, /검색 결과가 없어요/);
  await click(industryInput());
  await click(industryOptions()[1]);
  assert.match(industryResults().textContent, /토목공사업/);
  assert.doesNotMatch(document.body.textContent, /업종을 검색하지 못했어요/);
});

test("주력업종 검색의 공백을 지우면 입력칸에 초점이 돌아와도 검색어는 비어 있다", async t => {
  const queries = [];
  await mounted(t, React.createElement(Screen, {
    data: data(), view: "edit", onSearchIndustries: async keyword => { queries.push(keyword); return []; },
  }));
  const input = industryInput();
  await act(async () => input.focus());
  await inputValue(input, " ");
  const clear = button("검색어 지우기");
  await act(async () => clear.focus());
  await click(clear);
  assert.equal(input.value, "");
  assert.equal(document.activeElement, input);
  assert.equal(input.getAttribute("aria-expanded"), "true");
  assert.equal(industryOptions()[0].getAttribute("aria-selected"), "true");
  assert.deepEqual(queries, []);
});

test("회사 정보 관리에서 최근 업데이트는 한국 날짜이고 사진 편집은 직접 편집에만 있다", async t => {
 const profile = {...data(), basic: {...basic(), updatedAt: "2026-11-24T15:00:00Z"}};
 await mounted(t, React.createElement(Screen, {view:"detail", data:profile}));
 assert.match(document.body.textContent, /최근 업데이트 2026\.11\.25/);
 assert.doesNotMatch(document.body.textContent, /프로필 사진 업로드|프로필 사진은 직접 편집/);
 assert.equal(document.querySelector('input[type="file"]'), null);
});

test("회사 사진 변경 알림은 확정 후 같은 계정과 회사의 상세 첫 진입에서만 보인다", async t => {
 const {default:Layout} = await vite.ssrLoadModule("/src/app/my/company/layout.tsx");
 const page = (view, key) => React.createElement(Layout, null, React.createElement(Controller, {view, key}));
 const notice = /프로필 사진을 변경했어요!/;
 for (const [name, confirmed, accountId, companyId, expected, save] of [
  ["저장하기로 돌아온 뒤 다시 진입", true, 42, 77, true, true],
  ["사진이 이미 저장되어 돌아가기로 진입", true, 42, 77, true],
  ["확정 실패", false, 42, 77, false],
  ["계정 전환", true, 43, 77, false],
  ["회사 전환", true, 42, 78, false],
 ]) {
  await t.test(name, async t => {
   const original = globalThis.__companySession;
   t.after(() => {globalThis.__companySession = original});
   const calls = photoServer(t, () => confirmed
    ? ok({...basic(), profilePhotoUrl:"https://objects.example.test/new-photo"})
    : Response.json({isSuccess:false, code:"COMPANY_PROFILE_PHOTO_UPLOAD_NOT_FOUND"}, {status:404}));
   const read = globalThis.fetch;
   t.mock.method(globalThis,"fetch",async(url,init) => {
    if(new URL(url).pathname.endsWith("/companies/78")) return ok({...basic(),companyId:78});
    return read(String(url).replace("/companies/78/", "/companies/77/"),init);
   });
   const root = await mounted(t, page("edit","edit"));
   await choosePhoto(photoFile());
   assert.deepEqual(calls,["session","storage","confirm"]);
   if(save){
    const routes=recordReplacements(t);
    await inputValue(document.querySelector('input[type="tel"]'),"051-999-0000");
    await click(button("저장하기"));
    assert.deepEqual(routes,["/my/company"]);
   }
   globalThis.__companySession = {...original, accountId, companyId};
   await act(async () => root.render(page("detail","first")));
   await settle();
   assert.match(document.body.textContent,/테스트 회사/);
   assert.equal(notice.test(document.body.textContent),expected);
   globalThis.__companySession = original;
   await act(async () => root.render(page("detail","second")));
   await settle();
   assert.doesNotMatch(document.body.textContent,notice);
  });
 }
});

for (const scenario of ["실패 후 재시도", "실패 후 이탈", "상세 조회 후 확정", "확정 전 시작한 조회가 마지막에 도착"]) {
 test(`회사 사진 변경 알림과 새 사진을 같은 상세에서 한 번만 확인한다 · ${scenario}`, async t => {
  const {default:Layout} = await vite.ssrLoadModule("/src/app/my/company/layout.tsx");
  const page = key => React.createElement(Layout, null, React.createElement(Controller, {view:key === "edit" ? "edit" : "detail", key}));
  const notice = /프로필 사진을 변경했어요!/;
  const photo = name => ok({...basic(), profilePhotoUrl:"https://objects.example.test/" + name});
  const late = !scenario.startsWith("실패");
  const confirmed = Promise.withResolvers();
  const previous = Promise.withResolvers();
  let updated = false, first = true;
  const calls = photoServer(t, async () => {
   if (late) await confirmed.promise;
   updated = true;
   return photo("new-photo");
  });
  const read = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, init) => {
   if (!new URL(url).pathname.endsWith("/companies/77") || !calls.includes("confirm")) return read(url, init);
   if (first) {
    first = false;
    if (!late) return Response.json({isSuccess:false}, {status:503});
    if (scenario.startsWith("확정 전")) return previous.promise;
   }
   return photo(updated ? "new-photo" : "old-photo");
  });
  const root = await mounted(t, page("edit"));
  await choosePhoto(photoFile());
  assert.deepEqual(calls, ["session", "storage", "confirm"]);
  const visit = async key => { await act(async () => root.render(page(key))); await settle(); };
  const image = () => document.querySelector('[role="img"][aria-label="회사 프로필"]')?.style.backgroundImage;
  await visit("first");
  assert.doesNotMatch(document.body.textContent, notice);
  if (!late) {
   assert.match(document.body.textContent, /회사 정보를 불러오지 못했어요/);
   if (scenario === "실패 후 재시도") await click(button("다시 불러오기"));
  } else {
   if (scenario.startsWith("상세")) assert.match(image(), /old-photo/);
   await act(async () => confirmed.resolve());
   await settle();
   await act(async () => previous.resolve(photo("old-photo")));
   await settle();
  }
  if (scenario !== "실패 후 이탈") {
   assert.match(image(), /new-photo/);
   assert.match(document.body.textContent, notice);
   assert.doesNotMatch(document.body.textContent, /회사 정보를 불러오지 못했어요/);
  }
  await visit("second");
  assert.match(image(), /new-photo/);
  assert.doesNotMatch(document.body.textContent, notice);
 });
}

for (const photoFirst of [true, false]) {
test(`열린 상세에서 ${photoFirst ? "사진을 확정한 뒤 제안을 승인" : "제안을 승인한 뒤 사진을 확정"}해도 사진과 승인한 실적을 유지한다`, async t => {
 const {default:Layout} = await vite.ssrLoadModule("/src/app/my/company/layout.tsx");
 const page = view => React.createElement(Layout, null, React.createElement(Controller, {view, key:view}));
 const confirmed = Promise.withResolvers(), previous = Promise.withResolvers();
 const accepted = {...proposal(2), status:"DECIDED", items:proposal(2).items.map(item => ({...item, status:"ACCEPTED"}))};
 let updated = false, decided = false;
 const photo = () => ok({...basic(), updatedAt:(photoFirst ? decided : updated) ? "2026-10-20T00:00:00Z" : basic().updatedAt, profilePhotoUrl:"https://objects.example.test/" + (updated ? "new-photo" : "old-photo")});
 const calls = photoServer(t, async () => {
  await confirmed.promise;
  updated = true;
  return photo();
 });
 const read = globalThis.fetch;
 t.mock.method(globalThis, "fetch", async (url, init) => {
  const path = new URL(url).pathname;
  if (path.endsWith("/companies/77")) {
   const profile = photo();
   if (photoFirst && updated && !decided) await previous.promise;
   return profile;
  }
  if (path.endsWith("/decisions")) {
   decided = true;
   return ok({proposal:accepted, conflictReason:null});
  }
  if (decided && path.endsWith("/profile-change-proposals")) return ok({items:[accepted], page:0, size:2, totalPages:1, totalElements:1});
  if (path.endsWith("/construction-capability-assessments")) {
   if (photoFirst ? updated && !decided : decided && !updated) await previous.promise;
   const cap = capabilities();
   if (decided) cap.industries[0].assessments[0].amountKrw = "200";
   return ok(cap);
  }
  return read(url, init);
 });
 const root = await mounted(t, page("edit"));
 await choosePhoto(photoFile());
 assert.deepEqual(calls, ["session", "storage", "confirm"]);
 await act(async () => root.render(page("detail")));
 await settle();
 assert.match(document.body.textContent, /시공능력평가액100원/);
 const confirmPhoto = async () => { await act(async () => confirmed.resolve()); await settle(); };
 if (photoFirst) await confirmPhoto();
 await click(button("새로 확인된 회사 정보"));
 await click(document.querySelector('input[type="checkbox"]'));
 await click(button("선택한 정보 업데이트"));
 if (!photoFirst) await confirmPhoto();
 const assertPhoto = () => assert.deepEqual({
  date:document.body.textContent.match(/최근 업데이트 ([\d.]+)/)?.[1],
  photo:document.querySelector('[role="img"][aria-label="회사 프로필"]').style.backgroundImage.match(/(new|old)-photo/)?.[0],
 }, {date:"2026.10.20", photo:"new-photo"});
 const assertAccepted = () => {
  assert.match(document.body.textContent, /시공능력평가액200원/);
  assert.doesNotMatch(document.body.textContent, /새로 확인된 회사 정보/);
 };
 assertPhoto();
 if (photoFirst) assertAccepted();
 await act(async () => previous.resolve());
 await settle();
 assertPhoto();
 assertAccepted();
});
}

test("직접 편집 확인 창을 닫은 뒤 사진 변경 안내가 한 번만 5초간 보인다", async t => {
 const {default:Layout} = await vite.ssrLoadModule("/src/app/my/company/layout.tsx");
 const page = view => React.createElement(Layout, null, React.createElement(Controller, {view, key:view}));
 const confirmed = Promise.withResolvers();
 const notice = /프로필 사진을 변경했어요!/;
 photoServer(t, async () => { await confirmed.promise; return ok({...basic(), profilePhotoUrl:"https://objects.example.test/new-photo"}); });
 const root = await mounted(t, page("edit"));
 await choosePhoto(photoFile());
 await act(async () => root.render(page("detail")));
 await settle();
 await click(button("직접 편집"));
 t.mock.timers.enable({apis:["setTimeout"]});
 t.mock.method(window, "setTimeout", setTimeout);
 t.mock.method(window, "clearTimeout", clearTimeout);
 await act(async () => confirmed.resolve());
 assert.ok(document.querySelector('[role="dialog"]'));
 assert.doesNotMatch(document.body.textContent, notice);
 await act(async () => t.mock.timers.tick(6_100));
 await act(async () => button("그대로 두기").click());
 assert.equal(document.querySelector('[role="dialog"]'), null);
 assert.match(document.body.textContent, notice);
 await act(async () => t.mock.timers.tick(4_999));
 assert.match(document.body.textContent, notice);
 await act(async () => t.mock.timers.tick(1));
 assert.doesNotMatch(document.body.textContent, notice);
 await act(async () => button("직접 편집").click());
 await act(async () => button("그대로 두기").click());
 assert.doesNotMatch(document.body.textContent, notice);
});

for (const [action, result] of [
 ["제안 없음", null],
 ["닫기", null],
 ["선택한 정보 업데이트", /정보가 새롭게 업데이트되었어요!/],
 ["선택 정보 유지", /선택한 회사 정보를 유지했어요[.]/],
]) {
test(`최신 정보 조회와 변경 제안 검토 후 사진 확정 안내는 5초 동안만 보인다 · ${action}`, async t => {
 const {default:Layout} = await vite.ssrLoadModule("/src/app/my/company/layout.tsx");
 const page = view => React.createElement(Layout, null, React.createElement(Controller, {view, key:view}));
 const confirmed = Promise.withResolvers(), refresh = Promise.withResolvers();
 const notice = /프로필 사진을 변경했어요!/;
 let updated = false;
 const photo = () => ok({...basic(), profilePhotoUrl:updated ? "https://objects.example.test/new-photo" : null});
 photoServer(t, async () => { await confirmed.promise; updated = true; return photo(); });
 const read = globalThis.fetch;
 t.mock.method(globalThis, "fetch", async (url, init) => {
  const path = new URL(url).pathname;
  if (path.endsWith("/companies/77")) return photo();
  if (path.endsWith("/profile-enrichment-runs")) return refresh.promise;
  if (action === "제안 없음" && path.endsWith("/profile-change-proposals")) return ok({items:[], page:0, size:2, totalPages:0, totalElements:0});
  return read(url, init);
 });
 const root = await mounted(t, page("edit"));
 await choosePhoto(photoFile());
 await act(async () => root.render(page("detail")));
 await settle();
 await click(button("최신 정보 불러오기"));
 t.mock.timers.enable({apis:["setTimeout"]});
 t.mock.method(window, "setTimeout", setTimeout);
 t.mock.method(window, "clearTimeout", clearTimeout);
 await act(async () => confirmed.resolve());
 await act(async () => t.mock.timers.tick(6_100));
 assert.match(document.body.textContent, /최신 정보를 불러오는중/);
 assert.doesNotMatch(document.body.textContent, notice);
 await act(async () => refresh.resolve(ok({id:"run", status:"COMPLETED", totalSteps:1, completedSteps:1, steps:[{type:"NARA_REGISTERED_INDUSTRIES", status:"SUCCESS"}]})));
 assert.doesNotMatch(document.body.textContent, /불러오는중/);
 if (action !== "제안 없음") {
  assert.ok(document.querySelector('[role="dialog"]'));
  assert.doesNotMatch(document.body.textContent, notice);
  await act(async () => t.mock.timers.tick(6_100));
  assert.doesNotMatch(document.body.textContent, notice);
  if (result) await act(async () => document.querySelector('input[type="checkbox"]').click());
  await act(async () => button(action).click());
  assert.equal(document.querySelector('[role="dialog"]'), null);
  if (result) {
   assert.match(document.body.textContent, result);
   assert.doesNotMatch(document.body.textContent, notice);
   await act(async () => t.mock.timers.tick(4_999));
   assert.match(document.body.textContent, result);
   assert.doesNotMatch(document.body.textContent, notice);
   await act(async () => t.mock.timers.tick(1));
   assert.doesNotMatch(document.body.textContent, result);
  }
 }
 assert.match(document.body.textContent, notice);
 await act(async () => t.mock.timers.tick(4_999));
 assert.match(document.body.textContent, notice);
 await act(async () => t.mock.timers.tick(1));
 assert.doesNotMatch(document.body.textContent, notice);
 await act(async () => root.render(page("edit")));
 await act(async () => root.render(page("detail")));
 assert.doesNotMatch(document.body.textContent, notice);
});

test(`이미 본 사진 안내는 다시 보이지 않고 다음 사진 변경은 알린다 · ${action === "제안 없음" ? "최신 정보 재조회" : action}`, async t => {
 const {default:Layout} = await vite.ssrLoadModule("/src/app/my/company/layout.tsx");
 const page = view => React.createElement(Layout, null, React.createElement(Controller, {view, key:view}));
 const notice = /프로필 사진을 변경했어요!/;
 const calls = photoServer(t, () => ok({...basic(), profilePhotoUrl:"https://objects.example.test/new-photo"}));
 const root = await mounted(t, page("edit"));
 await choosePhoto(photoFile());
 t.mock.timers.enable({apis:["setTimeout"]});
 t.mock.method(window, "setTimeout", setTimeout);
 t.mock.method(window, "clearTimeout", clearTimeout);
 await act(async () => root.render(page("detail")));
 await act(async () => t.mock.timers.tick(4_000));
 assert.match(document.body.textContent, notice);
 if (action === "제안 없음") {
  const read = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, init) => {
   const path = new URL(url).pathname;
   if (path.endsWith("/profile-enrichment-runs")) return ok({id:"run", status:"COMPLETED", totalSteps:1, completedSteps:1, steps:[{type:"NARA_REGISTERED_INDUSTRIES", status:"SUCCESS"}]});
   if (path.endsWith("/profile-change-proposals")) return ok({items:[], page:0, size:2, totalPages:0, totalElements:0});
   return read(url, init);
  });
  await act(async () => button("최신 정보 불러오기").click());
 } else {
  await act(async () => button("새로 확인된 회사 정보").click());
  assert.doesNotMatch(document.body.textContent, notice);
  await act(async () => t.mock.timers.tick(2_000));
  if (result) await act(async () => document.querySelector('input[type="checkbox"]').click());
  await act(async () => button(action).click());
  assert.equal(document.querySelector('[role="dialog"]'), null);
  if (result) {
   assert.match(document.body.textContent, result);
   await act(async () => t.mock.timers.tick(5_000));
   assert.doesNotMatch(document.body.textContent, result);
  }
 }
 assert.doesNotMatch(document.body.textContent, notice);
 window.setTimeout.mock.restore();
 window.clearTimeout.mock.restore();
 t.mock.timers.reset();
 await act(async () => root.render(page("edit")));
 await choosePhoto(photoFile("image/png", 8));
 await act(async () => root.render(page("detail")));
 assert.equal(calls.filter(call => call === "confirm").length, 2);
 assert.match(document.body.textContent, notice);
});
}

function capabilityProposal() {
  const p = proposal(1);
  return { ...p, items: [{ ...p.items[0], canSelectCapabilityFields: true,
    beforeValue: { amountKrw: 3470000000, representativeLicense: false, assessmentYear: 2025 },
    afterValue: { amountKrw: 3890000000, representativeLicense: true, assessmentYear: 2025 },
  }] };
}

async function openChanges(t, current, decide) {
  profileServer(t, { decision: decide });
  const read = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, init) => new URL(url).pathname.endsWith("/profile-change-proposals")
    ? ok({ items: [current], page: 0, size: 2, totalPages: 1, totalElements: 1 }) : read(url, init));
  await mounted(t, React.createElement(Controller, { view: "detail" }));
  await click(button("새로 확인된 회사 정보"));
}
const changes = () => [...document.querySelectorAll('[role="dialog"] label')];
const checkChange = index => click(changes()[index].querySelector("input"));

for (const [index, field, nextDecision] of [[0, "AMOUNT_KRW", "REJECT"], [1, "REPRESENTATIVE_LICENSE", "ACCEPT"]]) {
  test(`회사 정보에서 ${field}만 수락한 뒤 나머지 변경만 새 버전으로 다시 결정한다`, async t => {
    const p = capabilityProposal(), writes = [];
    await openChanges(t, p, body => {
      writes.push(body);
      const item = p.items[0];
      const name = index === 0 ? "amountKrw" : "representativeLicense";
      p.items = [{ ...item, version: item.version + 1, canSelectCapabilityFields: false,
        beforeValue: { ...item.beforeValue, [name]: item.afterValue[name] },
        status: writes.length === 1 ? "PENDING" : nextDecision === "REJECT" ? "REJECTED" : "ACCEPTED",
      }];
      return ok({ proposal: p, conflictReason: null });
    });
    const rows = ["25년 시공능력평가액34.7억원38.9억원", "대표면허미보유보유"];
    assert.deepEqual(changes().map(el => el.textContent), rows);
    assert.equal(button("선택한 정보 업데이트").disabled, true);
    await checkChange(index);
    assert.doesNotMatch(document.body.textContent, /선택 정보 유지/);
    await click(button("선택한 정보 업데이트"));
    assert.deepEqual(writes[0], { items: [{ itemId: "i", expectedVersion: 1, decision: "ACCEPT", acceptedCapabilityField: field }] });
    await click(button("새로 확인된 회사 정보"));
    assert.deepEqual(changes().map(el => el.textContent), [rows[1-index]]);
    assert.equal(button("선택한 정보 업데이트").disabled, true);
    await checkChange(0);
    await click(button(nextDecision === "REJECT" ? "선택 정보 유지" : "선택한 정보 업데이트"));
    assert.deepEqual(writes[1], { items: [{ itemId: "i", expectedVersion: 2, decision: nextDecision }] });
    assert.doesNotMatch(document.body.textContent, /새로 확인된 회사 정보/);
  });
}

for (const decision of ["ACCEPT", "REJECT"]) {
  test(`두 값을 모두 선택한 ${decision}는 인증·업종과 함께 항목마다 한 번씩만 보낸다`, async t => {
    const p = capabilityProposal(), writes = [];
    p.items.push(
      { itemId: "women", version: 3, status: "PENDING", fieldType: "PUBLIC_CERTIFICATION", target: { type: "WOMEN_OWNED" }, beforeValue: { status: "YES" }, afterValue: { status: "NO" } },
      { itemId: "industry", version: 4, status: "PENDING", fieldType: "INDUSTRY", target: { industryName: "건축공사업" }, beforeValue: { present: false }, afterValue: { present: true } },
    );
    await openChanges(t, p, body => { writes.push(body); return ok({ proposal: p }); });
    assert.equal(changes().length, 4);
    assert.equal(changes()[2].textContent, "여성기업해당해당 없어요");
    assert.equal(changes()[3].textContent, "건축공사업미등록등록");
    for (const index of [2, 3, 1]) await checkChange(index);
    assert.doesNotMatch(document.body.textContent, /선택 정보 유지/);
    await checkChange(0);
    await click(button(decision === "REJECT" ? "선택 정보 유지" : "선택한 정보 업데이트"));
    assert.deepEqual(writes, [{ items: p.items.map(item => ({ itemId: item.itemId, expectedVersion: item.version, decision })) }]);
  });
}

test("개별 선택을 지원하지 않는 서버의 금액·면허 변경은 하나로 결정한다", async t => {
  const p = capabilityProposal(), writes = [];
  delete p.items[0].canSelectCapabilityFields;
  await openChanges(t, p, body => { writes.push(body); return ok({ proposal: p }); });
  assert.equal(changes().length, 1);
  assert.match(changes()[0].textContent, /34.7억원38.9억원.*대표면허/);
  await checkChange(0);
  await click(button("선택한 정보 업데이트"));
  assert.deepEqual(writes, [{ items: [{ itemId: "i", expectedVersion: 1, decision: "ACCEPT" }] }]);
});

test("개별 수락 재시도는 선택을 보존하고 버전 충돌 뒤에는 남은 변경을 다시 선택한다", async t => {
  const p = capabilityProposal(), writes = [];
  await openChanges(t, p, body => {
    writes.push(body);
    if (writes.length === 1) return Response.json({ isSuccess: false }, { status: 503 });
    const item = p.items[0];
    p.items = [{ ...item, version: 2, canSelectCapabilityFields: false, beforeValue: { ...item.beforeValue, amountKrw: item.afterValue.amountKrw } }];
    return Response.json({ isSuccess: false, data: { proposal: p, conflictReason: "VERSION_CONFLICT" } }, { status: 409 });
  });
  await checkChange(1);
  await click(button("선택한 정보 업데이트"));
  assert.equal(changes()[1].querySelector("input").checked, true);
  await click(button("선택한 정보 업데이트"));
  assert.deepEqual(writes[0], writes[1]);
  assert.equal(writes[1].items[0].acceptedCapabilityField, "REPRESENTATIVE_LICENSE");
  assert.deepEqual(changes().map(el => el.textContent), ["대표면허미보유보유"]);
  assert.equal(changes()[0].querySelector("input").checked, false);
  assert.equal(button("선택한 정보 업데이트").disabled, true);
  assert.match(document.querySelector('[role="alert"]').textContent, /다른 사용자가 정보를 변경/);
});

async function mountUpdatePreview(t) {
  const { PreviewProvider } = await vite.ssrLoadModule("/src/features/reference-preview/preview-provider.tsx");
  const { PreviewProfile } = await vite.ssrLoadModule("/src/features/reference-preview/preview-profile.tsx");
  const { readReferenceProfile } = await vite.ssrLoadModule("/src/data/reference-preview/reader.ts");
  await mounted(t, React.createElement(PreviewProvider, { initialProfile: readReferenceProfile(), initialAlerts: [] },
    React.createElement(PreviewProfile, { frameId: "3135:71126" })));
}

async function openRegistrationUpdates(t, selection) {
  const { PreviewProvider } = await vite.ssrLoadModule("/src/features/reference-preview/preview-provider.tsx");
  const { PreviewProfile } = await vite.ssrLoadModule("/src/features/reference-preview/preview-profile.tsx");
  const { readReferenceProfile } = await vite.ssrLoadModule("/src/data/reference-preview/reader.ts");
  const { applyPreviewPerformance } = await vite.ssrLoadModule("/src/features/reference-preview/figma-performance.tsx");
  const interior = { code: "TEST-IND-02", industryId: 9, name: "실내건축공사업" };
  const roof = { code: "4991", industryId: 8, name: "지붕판금·건축물조립" };
  const items = selection === "지붕판금" ? [roof] : selection === "두 업종" ? [interior, roof] : [interior];
  const primaryIndustryCode = items[0].code;
  const initialProfile = applyPreviewPerformance(readReferenceProfile(), {
    primaryIndustryCode, amountKrw: "185000000", assessmentYear: null, representativeLicense: true, certifications: {},
  }, { items, primaryIndustryCode });
  await mounted(t, React.createElement(PreviewProvider, { initialProfile, initialAlerts: [] },
    React.createElement(PreviewProfile, { view: "detail" })));
  t.mock.method(window, "setTimeout", callback => { callback(); return 0; }, { times: 1 });
  await click(button("최신 정보 불러오기"));
}

test("등록 미리보기의 금액·면허·평가연도가 모두 같을 때만 평가 변경 제안을 제외한다", async () => {
  const { readReferenceProfile, readReferenceProfileUpdates } = await vite.ssrLoadModule("/src/data/reference-preview/reader.ts");
  const profile = readReferenceProfile();
  const assessment = profile.capabilities.industries[0].assessments[0];
  const same = { amountKrw: "3890000000", representativeLicense: true, assessmentYear: 2025 };
  for (const [change, expected] of [
    [{}, false], [{ amountKrw: 3890000000 }, false], [{ amountKrw: "03890000000" }, false],
    [{ amountKrw: "185000000" }, true], [{ representativeLicense: false }, true], [{ assessmentYear: 2024 }, true],
  ]) {
    Object.assign(assessment, same, change);
    const items = readReferenceProfileUpdates(profile)[0].items;
    assert.equal(items.some(item => item.fieldType === "CAPABILITY_AMOUNT"), expected);
    assert.equal(items.filter(item => item.fieldType === "PUBLIC_CERTIFICATION").length, 2);
  }
});

test("등록 미리보기에서 연도 없는 대표 평가를 통째로 갱신하면 제안한 평가연도도 반영한다", async t => {
  await openRegistrationUpdates(t, "지붕판금");
  assert.doesNotMatch(document.body.textContent, /25년 시공능력평가액/);
  const row = changes().find(item => item.textContent.includes("38.9억원"));
  await click(row.querySelector("input"));
  await click(button("선택한 정보 업데이트"));
  assert.match(document.body.textContent, /25년 시공능력평가액38\.9억 원/);
});

test("등록 미리보기에서 지붕판금 실적이 없으면 최신 정보에 회사 인증만 제안한다", async t => {
  await openRegistrationUpdates(t, "실내건축");
  assert.deepEqual(changes().map(row => row.querySelector("strong").textContent), ["여성기업", "장애인기업"]);
  await checkChange(0);
  await click(button("선택한 정보 업데이트"));
  assert.match(document.body.textContent, /시공능력평가액1\.85억 원/);
  assert.match(document.body.textContent, /대표면허보유/);
});

test("등록 미리보기의 대표 실적이 실내건축이어도 최신 정보는 지붕판금 평가액만 변경한다", async t => {
  await openRegistrationUpdates(t, "두 업종");
  const row = changes().find(item => item.textContent.includes("38.9억원"));
  await click(row.querySelector("input"));
  await click(button("선택한 정보 업데이트"));
  assert.match(document.body.textContent, /시공능력평가액1\.85억 원/);
  assert.match(document.body.textContent, /실내건축공사업 · 실내건축공사업1\.85억 원/);
  assert.match(document.body.textContent, /지붕판금·건축물조립 · 지붕판금·건축물조립38\.9억 원/);
  assert.match(row.textContent, /지붕판금·건축물조립/);
});

test("변경 제안 미리보기에서 여성기업만 수락하면 장애인기업 기존 인증을 유지한다", async t => {
  await mountUpdatePreview(t);
  const certificationValues = () => ["여성기업", "장애인기업", "사회적기업"].map(label =>
    [...document.querySelectorAll("div")].find(el => el.textContent.startsWith(label) && el.nextElementSibling?.tagName === "P")?.nextElementSibling.textContent);
  assert.deepEqual(certificationValues(), ["해당", "해당", "해당 없음"]);
  await click(changes().find(el => el.textContent.startsWith("여성기업")).querySelector("input"));
  await click(button("선택한 정보 업데이트"));
  assert.deepEqual(certificationValues(), ["해당 없음", "해당", "해당 없음"]);
});

test("두 업종 중 한 업종의 대표면허만 변경돼도 선택 창에 평가 대상이 표시된다", async t => {
  const profile = data(), p = capabilityProposal(), item = p.items[0];
  const [first] = profile.capabilities.industries;
  profile.capabilities.industries.push({
    industryId: 9, industryCode: "2000", industryName: "건축공사업",
    assessments: [{ ...first.assessments[0], assessmentId: "b", assessmentSubjectName: "건축공사업" }],
  });
  p.items = [{ ...item, canSelectCapabilityFields: false, target: { assessmentSubjectName: "건축공사업" },
    beforeValue: { ...item.beforeValue, amountKrw: item.afterValue.amountKrw } }];
  await mounted(t, React.createElement(Screen, { data: { ...profile, proposals: [p] }, view: "detail", updatesOpen: true }));
  assert.deepEqual(changes().map(row => row.textContent), ["건축공사업대표면허미보유보유"]);
});

test("평가액을 수락한 후 직접 고친 금액은 남은 대표면허를 수락해도 유지된다", async t => {
  await mountUpdatePreview(t);
  await checkChange(0);
  await click(button("선택한 정보 업데이트"));
  await click(button("직접 편집"));
  await click(button("직접 입력하기"));
  await inputValue(document.querySelector('input[aria-label="시공능력평가액"]'), "4000000000");
  await click(button("저장하기"));
  assert.match(document.body.textContent, /40억 원/);
  t.mock.method(window, "setTimeout", callback => { callback(); return 0; }, { times: 1 });
  await click(button("최신 정보 불러오기"));
  assert.equal(changes()[0].textContent, "대표면허미보유보유");
  await checkChange(0);
  await click(button("선택한 정보 업데이트"));
  assert.match(document.body.textContent, /40억 원/);
  assert.match(document.body.textContent, /대표면허(?: 여부)?(?:해당|보유)/);
});

async function openDocumentBox(t, permitted = true) {
  const { CompanyDocumentBox } = await vite.ssrLoadModule("/src/features/company-documents/company-document-box.tsx");
  const session = globalThis.__companySession;
  globalThis.__companySession = { ...session, hasPermission: code => permitted && code === "COMPANY_VERIFICATION_DOCUMENT_MANAGE" };
  t.after(() => { globalThis.__companySession = session; window.sessionStorage.clear(); });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    calls.push(init.method ?? "GET");
    return ok({ content: [], totalPages: 0, totalElements: 0 });
  });
  await mounted(t, React.createElement(CompanyDocumentBox));
  return calls;
}

async function chooseDocument(type, size = 1024) {
  const input = document.querySelector('input[type="file"]');
  Object.defineProperty(input, "files", { value: [{ name: "주식회사.pdf", type, size }], configurable: true });
  await act(async () => input.dispatchEvent(new window.Event("change", { bubbles: true })));
}

test("서류함 최초 첨부는 관리 권한을 확인하고 열기만 해서는 문서를 만들지 않는다", async t => {
  const calls = await openDocumentBox(t, false);
  assert.match(document.body.textContent, /회사 관리자에게 권한을 요청/);
  assert.doesNotMatch(document.body.textContent, /사업자등록증명서/);
  assert.deepEqual(calls, ["GET"]);
});

test("지원하지 않는 형식과 빈 파일 및 10MB 초과는 요청 전에 차단하고 첨부 취소 후 같은 파일을 다시 고른다", async t => {
  const calls = await openDocumentBox(t);
  await click(button("사업자등록증명서"));
  assert.ok(button("업로드하기").disabled);
  for (const [type, size, message] of [["text/plain", 200, "파일 형식"], ["image/jpeg", 0, "파일 크기"], ["image/png", 10485761, "파일 크기"]]) {
    await chooseDocument(type, size);
    assert.ok(document.body.textContent.includes(message));
    await click(button("다시 업로드하기"));
    assert.ok(button("업로드하기").disabled);
  }
  await chooseDocument("application/pdf", 10485760);
  assert.ok(!button("업로드하기").disabled);
  await click(button("첨부 파일 삭제"));
  assert.ok(button("업로드하기").disabled);
  await chooseDocument("application/pdf", 10485760);
  await click(button("닫기"));
  assert.match(document.body.textContent, /금방 끝나요/);
  await click(button("계속 진행하기"));
  assert.ok(!button("업로드하기").disabled);
  assert.match(document.body.textContent, /주식회사.pdf/);
  await click(button("닫기"));
  await click(button("돌아가기"));
  assert.equal(document.querySelector("[role=dialog]"), null);
  assert.ok(calls.every(method => method === "GET"));
});

test("등록 화면의 뒤로가기는 첨부가 있을 때만 이탈을 묻고 계속 진행하면 첨부를 보존한다", async t => {
  const { CompanyDocumentRegistrationClient } = await vite.ssrLoadModule("/src/features/company-onboarding/company-document-registration-client.tsx");
  const auth = globalThis.__companyAuth;
  globalThis.__companyAuth = { status: "authenticated", authentication: { account: { id: 42 } } };
  t.after(() => { globalThis.__companyAuth = auth; });
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  await mounted(t, React.createElement(CompanyDocumentRegistrationClient, { accessToken: "test", accountId: 42 }));
  assert.ok(document.querySelector('a[href="/auth/company/register"]'));
  const file = { name: "보관.pdf", type: "application/pdf", size: 60 };
  const input = document.querySelector('input[type="file"]');
  Object.defineProperty(input, "files", { value: { item: () => file } });
  await act(async () => input.dispatchEvent(new window.Event("change", { bubbles: true })));
  await click(button("서류 첨부 닫기"));
  assert.ok(document.querySelector('[role=dialog] a[href="/auth/company/register"]'));
  await click(button("계속 진행하기"));
  assert.match(document.body.textContent, /보관.pdf/);
  await click(button("첨부 파일 삭제"));
  assert.ok(document.querySelector('a[href="/auth/company/register"]'));
});

test("최초 첨부를 연달아 눌러도 한 번만 올리고 판독 상태 읽기 실패는 전송 없이 재조회한다", async t => {
  const { CompanyDocumentBox } = await vite.ssrLoadModule("/src/features/company-documents/company-document-box.tsx");
  const { createCompanyFixtureHandler, companyFixtureIds } = await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/company.ts");
  const transport = await vite.ssrLoadModule("/src/data/reference-preview/live-transport.ts");
  const handler = createCompanyFixtureHandler("document-entry-read-error");
  const original = window.location.href;
  dom.reconfigure({ url: "http://localhost/preview/live/my/documents?state=document-entry-read-error" });
  const restore = transport.installLiveFixtureTransport(handler);
  t.after(() => { restore(); dom.reconfigure({ url: original }); });
  await mounted(t, React.createElement(CompanyDocumentBox));
  await click(button("사업자등록증명서"));
  const input = document.querySelector('input[type="file"]');
  Object.defineProperty(input, "files", { value: [new File(["자료"], "사업자.pdf", { type: "application/pdf" })] });
  await act(async () => input.dispatchEvent(new window.Event("change", { bubbles: true })));
  const upload = button("업로드하기");
  await act(async () => { upload.click(); upload.click(); });
  for (let i = 0; i < 50 && !document.body.textContent.includes("상태 다시 확인"); i++) await settle();
  await click(button("상태 다시 확인"));
  const base = "/api/v1/company-documents/" + companyFixtureIds.documentId;
  assert.deepEqual(transport.readLiveFixtureRequests().map(request => request.method + " " + request.path.split("?")[0]), [
    "GET /api/v1/companies/77/documents",
    "GET /api/v1/company-documents/in-progress",
    "POST /api/v1/company-documents",
    "PUT /preview/live/mock-files/company-upload",
    "POST " + base + "/versions/" + companyFixtureIds.versionId + "/upload-completions",
    "GET " + base,
    "GET " + base,
  ]);
  assert.match(document.body.textContent, /텍스트 스캔 중/);
});

test("업로드 기한이 지난 경우 상태 확인 후 창을 닫아도 새 키로 다른 파일을 다시 첨부한다", async t => {
  const { CompanyDocumentBox } = await vite.ssrLoadModule("/src/features/company-documents/company-document-box.tsx");
  const { createCompanyFixtureHandler } = await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/company.ts");
  const transport = await vite.ssrLoadModule("/src/data/reference-preview/live-transport.ts");
  const handler = createCompanyFixtureHandler("documents-empty");
  const original = window.location.href;
  dom.reconfigure({ url: "http://localhost/preview/live/my/documents?state=document-entry-expiring-session" });
  const keys = [];
  const restore = transport.installLiveFixtureTransport((url, init) => {
    if (url.pathname === "/api/v1/company-documents" || url.pathname.endsWith("/versions")) keys.push(init.headers.get("Idempotency-Key"));
    if (url.pathname.endsWith("/upload-completions") && keys.length === 1) {
      return Response.json({ isSuccess: false, code: "COMPANY_DOCUMENT_UPLOAD_SESSION_EXPIRED" }, { status: 409 });
    }
    return handler(url, init);
  });
  t.after(() => { restore(); dom.reconfigure({ url: original }); });
  await mounted(t, React.createElement(CompanyDocumentBox));
  await click(button("사업자등록증명서"));
  for (const fileName of ["서류.pdf", "새서류.pdf"]) {
    const input = document.querySelector('input[type="file"]');
    Object.defineProperty(input, "files", { value: [new File(["자료"], fileName, { type: "application/pdf" })] });
    await act(async () => input.dispatchEvent(new window.Event("change", { bubbles: true })));
    await click(button("업로드하기"));
    for (let i = 0; i < 50 && !/상태 다시 확인|텍스트 스캔 중/.test(document.body.textContent); i++) await settle();
    if (fileName === "서류.pdf") {
      assert.match(document.body.textContent, /업로드 기한이 지났어요/);
      await click(button("상태 다시 확인"));
      assert.equal(transport.readLiveFixtureRequests().at(-1).method, "GET");
      assert.ok(button("업로드하기").disabled);
      await click(button("닫기"));
      await click(button("사업자등록증명서"));
      assert.match(document.body.textContent, /기한이 지나서 새 파일/);
      assert.doesNotMatch(document.body.textContent, /같은 파일을 다시 선택/);
    }
  }
  assert.equal(keys.length, 2);
  assert.equal(transport.readLiveFixtureRequests().filter(request => request.path.endsWith("/versions")).length, 1);
  assert.notEqual(keys[0], keys[1]);
  assert.match(document.body.textContent, /텍스트 스캔 중/);
});

async function attachDocument(t, scenario, intercept) {
  const { CompanyDocumentBox } = await vite.ssrLoadModule("/src/features/company-documents/company-document-box.tsx");
  const { createCompanyFixtureHandler, companyFixtureIds } = await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/company.ts");
  const transport = await vite.ssrLoadModule("/src/data/reference-preview/live-transport.ts");
  const handler = createCompanyFixtureHandler(scenario);
  const original = window.location.href;
  dom.reconfigure({ url: "http://localhost/preview/live/my/documents?state=" + scenario });
  const writes = [];
  const restore = transport.installLiveFixtureTransport((url, init) => {
    if (init.method === "POST") writes.push([url.pathname, JSON.parse(init.body || "{}")]);
    return intercept?.(url, init, () => handler(url, init)) ?? handler(url, init);
  });
  const auth = globalThis.__companyAuth;
  globalThis.__companyAuth = { authentication: { accessToken: "test-token", companyContext: { companyId: 77 } } };
  const redirects = globalThis.__companyReplacements;
  globalThis.__companyReplacements = [];
  t.after(() => {
    restore();
    dom.reconfigure({ url: original });
    globalThis.__companyAuth = auth;
    globalThis.__companyReplacements = redirects;
  });
  let poll;
  t.mock.method(window, "setTimeout", (callback, ms) => {
    assert.equal(ms, 1000);
    poll = callback;
    return 1;
  });
  async function upload(name) {
    poll = null;
    const input = document.querySelector('input[type="file"]');
    Object.defineProperty(input, "files", { value: [new File(["자료"], name, { type: "application/pdf" })] });
    await act(async () => input.dispatchEvent(new window.Event("change", { bubbles: true })));
    await click(button("업로드하기"));
    for (let i = 0; i < 50 && !poll; i++) await settle();
    assert.match(document.body.textContent, /텍스트 스캔 중/);
    await act(async () => poll());
    await settle();
  }
  await mounted(t, React.createElement(CompanyDocumentBox));
  await click(button("사업자등록증명서"));
  await upload("기존.pdf");
  return { upload, writes, ...companyFixtureIds, requests: transport.readLiveFixtureRequests };
}

for (const scenario of ["document-entry-retry", "document-entry-expired", "document-entry-unreadable"]) {
  test("서류함 판독 실패에서 재시도 기한과 재첨부 필요 여부에 맞게 처리한다 " + scenario, async t => {
    const { upload, writes, versionId, documentId } = await attachDocument(t, scenario);
    const base = "/api/v1/company-documents/" + documentId;
    if (scenario === "document-entry-retry") {
      await click(button("같은 파일로 다시 확인"));
      assert.equal(writes.length, 3);
      assert.equal(writes[2][0], base + "/versions/" + versionId + "/ocr-attempts");
    } else {
      assert.doesNotMatch(document.body.textContent, /같은 파일로 다시 확인/);
      assert.match(document.body.textContent, scenario === "document-entry-expired" ? /재시도 기한이 지났어요/ : /정보를 불러오지 못했어요/);
      await click(button("다시 업로드하기"));
      await upload("새서류.pdf");
      assert.equal(writes.length, 4);
      assert.equal(writes[2][0], base + "/versions");
      assert.equal(writes[2][1].replacesVersionId, versionId);
      assert.equal(writes[2][1].originalFilename, "새서류.pdf");
      assert.notEqual(writes[3][0], writes[1][0]);
    }
    assert.match(document.body.textContent, /회사가 맞나요/);
  });
}

test("서류함에서 새 회사를 등록하면 입찰공고로 이동하지 않고 등록된 목록과 완료 창을 보여 준다", async t => {
  const reload = Promise.withResolvers();
  let reads = 0;
  const { requests } = await attachDocument(t, "documents-empty", (url, init, respond) => {
    if (url.pathname.endsWith("/documents") && ++reads === 2) return reload.promise.then(respond);
  });
  assert.ok(button("다음").closest('[role="dialog"] [data-company-entry="documents"]'));
  for (const label of ["다음", "다음", "다음", "대표자예요", "다음", "상관없어요", "회사 등록하기"]) await click(button(label));
  assert.match(document.body.textContent, /회사 등록이 완료되었어요/);
  assert.deepEqual(globalThis.__companyReplacements, []);
  const registration = requests().findIndex(request => request.path === "/api/v1/company-registrations");
  assert.notEqual(registration, -1);
  assert.equal(reads, 2);
  await click(button("확인"));
  assert.equal(document.querySelector("[role=dialog]"), null);
  assert.match(document.body.textContent, /회사 서류를 불러오고 있어요/);
  assert.doesNotMatch(document.body.textContent, /사업자등록증명서/);
  await act(async () => reload.resolve());
  assert.ok(requests().slice(registration + 1).some(request => request.path.includes("/companies/77/documents")));
  assert.match(document.body.textContent, /미리보기/);
});

async function submitDocumentPerformance() {
  for (const label of ["다음", "다음", "직접 입력하기", "다음", "네, 있어요", "다음"]) await click(button(label));
  if (button("해당 없어요").getAttribute("aria-pressed") !== "true") await click(button("해당 없어요"));
  await click(document.querySelector('[data-registration-performance="certifications"] button[type="submit"]'));
  for (const label of ["다음", "대표자예요", "다음", "상관없어요", "회사 등록하기"]) await click(button(label));
}

test("서류함 등록 후 수기 실적 저장 실패를 복구한 다음에만 인증된 목록을 다시 불러온다", async t => {
  const saving = Promise.withResolvers();
  let attempts = 0;
  const { requests } = await attachDocument(t, "documents-empty", url => {
    if (url.pathname.endsWith("/construction-capability-assessments") && ++attempts === 1) return saving.promise;
  });
  await submitDocumentPerformance();
  const reads = () => requests().filter(request => request.path.includes("/companies/77/documents")).length;
  assert.equal(reads(), 1);
  assert.doesNotMatch(document.body.textContent, /회사 등록이 완료되었어요/);
  const dialog = document.querySelector('[role="dialog"]');
  await click(button("닫기"));
  await act(async () => dialog.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await act(async () => dialog.parentElement.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true })));
  assert.match(dialog.textContent, /저장하고 있어요/);
  assert.equal(reads(), 1);
  await act(async () => saving.resolve(Response.json({ isSuccess: false, code: "INTERNAL_SERVER_ERROR" }, { status: 503 })));
  assert.match(document.body.textContent, /저장되지 않은 항목/);
  await click(button("입력 정보 저장 재시도"));
  assert.match(document.body.textContent, /회사 등록이 완료되었어요/);
  assert.equal(reads(), 2);
  assert.equal(requests().filter(request => request.path === "/api/v1/company-registrations").length, 1);
  assert.deepEqual(globalThis.__companyReplacements, []);
});

for (const review of [true, false]) {
  test("서류함에서 저장 중 닫기를 막고 등록 후 창을 닫으면 빈 목록을 숨긴다 " + (review ? "구성원 검토" : "수기 저장 실패"), async t => {
    const saving = Promise.withResolvers(), reload = Promise.withResolvers();
    let reads = 0, attempts = 0;
    await attachDocument(t, "documents-empty", async (url, init, respond) => {
      if (url.pathname.endsWith("/documents") && ++reads === 2) await reload.promise;
      if (url.pathname.endsWith("/construction-capability-assessments") && ++attempts === 1) return saving.promise;
      const result = await respond();
      if (!review || !url.pathname.endsWith("/company-registrations")) return result;
      const payload = await result.json();
      payload.data.registrationMode = "CONVERTED";
      payload.data.conflict = { caseId: 42, type: "IN_PLACE_MEMBER_REVIEW", status: "REVIEW_PENDING", verifiedCompanyId: 77, sourceCompanyId: 77, revision: 1, decisionDueAt: null };
      return Response.json(payload);
    });
    await submitDocumentPerformance();
    const dialog = document.querySelector('[role="dialog"]');
    await act(async () => dialog.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    assert.match(document.body.textContent, /저장하고 있어요/);
    assert.equal(reads, 1);
    await act(async () => saving.resolve(Response.json({ isSuccess: false, code: "INTERNAL_SERVER_ERROR" }, { status: 503 })));
    assert.match(document.body.textContent, /저장되지 않은 항목/);
    if (review) {
      await click(button("입력 정보 저장 재시도"));
      assert.equal(document.querySelector('a[href*="/my/company-merge/42?companyId=77"]').textContent, "구성원 검토 확인하기");
    }
    await click(button("닫기"));
    assert.equal(reads, 2);
    assert.match(document.body.textContent, /회사 서류를 불러오고 있어요/);
    assert.doesNotMatch(document.body.textContent, /사업자등록증명서|회사 등록이 완료되었어요/);
    await act(async () => reload.resolve());
    assert.match(document.body.textContent, /미리보기/);
  });
}

for (const [reason, change] of [
  ["서류", { documentId: "another-document" }],
  ["판본", { versionId: "another-version" }],
  ["사업자번호", { businessNumber: "1234567891" }],
  ["과거 판본", { current: false }],
  ["일치", {}],
]) {
  test("서류함의 최종 등록에서 현재 서류와 제안이 일치할 때만 회사를 자동 검색한다 · " + reason, async t => {
    const { requests } = await attachDocument(t, "documents-empty", async (url, init, respond) => {
      if (url.pathname.endsWith("/company-registrations")) {
        return Response.json({ isSuccess: false, code: "COMPANY_ALREADY_VERIFIED", message: "이미 인증된 회사" }, { status: 409 });
      }
      const response = await respond();
      const proposal = url.pathname.includes("/company-registration-proposals/");
      const processing = init.method === "GET" && url.pathname.includes("/company-documents/")
        && (await response.clone().json()).data?.status === "COMPANY_CONFIRMATION_REQUIRED";
      if (reason === "과거 판본" ? !processing : !proposal) return response;
      const payload = await response.json();
      return Response.json({ ...payload, data: { ...payload.data, ...change } });
    });
    for (const label of ["다음", "다음", "다음", "대표자예요", "다음", "상관없어요", "회사 등록하기"]) await click(button(label));
    assert.equal(requests().filter(r => r.path.endsWith("/company-registrations")).length, 1);
    assert.equal(requests().filter(r => r.path.startsWith("/api/v1/companies/search?")).length, reason === "일치" ? 1 : 0);
    if (reason !== "일치") {
      const link = [...document.links].find(a => a.textContent.includes("기존 회사에 소속 신청하기"));
      assert.ok(link, document.body.textContent.slice(-110));
      assert.match(link.pathname, /\/auth\/company\/find$/);
    }
  });
}

test("서류함은 이미 인증된 같은 번호의 회사를 확인하고 기존 소속이 있으면 중복 신청을 막는다", async t => {
  const { requests, writes } = await attachDocument(t, "document-entry-verified");
  assert.match(document.body.textContent, /이미 등록된 회사예요/);
  assert.match(document.body.textContent, /김\*찬/);
  assert.doesNotMatch(document.body.textContent, /김용찬/);
  assert.match(document.body.textContent, /개업일2009\.02/);
  assert.match(document.body.textContent, /전화번호-/);
  assert.equal(document.querySelector('a[href$="/qna"], a[href*="/qna?"]').textContent, "메이트 문의하기");
  assert.equal(requests().filter(r => r.path.startsWith("/api/v1/companies/search?")).length, 1);
  await click(button("소속 신청하기"));
  assert.match(document.body.textContent, /이미 소속된 회사/);
  assert.equal(writes.some(([url]) => url === "/api/v1/company-membership-requests"), false);
  await click(button("검색 결과로 돌아가기"));
  assert.equal(document.activeElement.getAttribute("role"), "dialog");
});

test("소속 없는 신청자는 신청·취소 중 창이 닫히지 않고 실패해도 메시지를 유지한다", async t => {
  const { DocumentCompanyMembership } = await vite.ssrLoadModule("/src/features/company-documents/document-company-membership.tsx");
  const { createCompanyFixtureHandler } = await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/company.ts");
  const handler = createCompanyFixtureHandler("onboarding-number-verified");
  const submit = Promise.withResolvers(), cancel = Promise.withResolvers();
  let closes = 0;
  const writes = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (init.method === "DELETE") return cancel.promise;
    if (init.method === "POST" && writes.push(JSON.parse(init.body)) === 1) return submit.promise;
    return handler(new URL(url), { ...init, method: init.method ?? "GET" });
  });
  await mounted(t, React.createElement(DocumentCompanyMembership, {
    accessToken: "test-token", document: { businessNumber: "3058178663" }, onClose: () => closes++,
  }));
  async function attemptClose() {
    const dialog = document.querySelector('[role="dialog"]');
    await click(button("닫기"));
    await act(async () => dialog.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await act(async () => dialog.parentElement.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true })));
    assert.equal(closes, 0);
  }
  const failure = () => Response.json({ isSuccess: false, message: "처리 실패" }, { status: 503 });
  await click(button("소속 신청하기"));
  await click(button("뒤로가기"));
  assert.match(document.body.textContent, /이미 등록된 회사예요/);
  for (const label of ["소속 신청하기", "다음", "대표자예요", "다음", "승인부탁드립니다."]) await click(button(label));
  assert.deepEqual(writes, []);
  await click(button("다음"));
  await attemptClose();
  await act(async () => submit.resolve(failure()));
  assert.match(document.body.textContent, /처리 실패/);
  assert.equal(document.querySelector("textarea").value, "승인부탁드립니다.");
  await click(button("다음"));
  assert.deepEqual(writes, Array(2).fill({ companyId: 77, representative: true, message: "승인부탁드립니다." }));
  assert.match(document.body.textContent, /소속 신청을 보냈어요/);
  await click(button("소속 신청 취소하기"));
  assert.equal(document.querySelector('[aria-label="소속 신청 완료 화면 닫기"]').hasAttribute("inert"), true);
  // JSDOM은 화면에 보이는 링크도 크기가 없으므로 실제처럼 탭 이동 후보에 포함한다.
  t.mock.method(HTMLElement.prototype, "getClientRects", () => [{}]);
  const close = button("닫기");
  close.focus();
  function tab(shiftKey) {
    const event = new window.KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true });
    document.activeElement.dispatchEvent(event);
    assert.equal(event.defaultPrevented, true);
  }
  for (const shift of [false, true]) {
    tab(shift);
    assert.equal(document.activeElement, close);
  }
  await attemptClose();
  await act(async () => cancel.resolve(failure()));
  assert.match(document.body.textContent, /처리 실패/);
  assert.match(document.body.textContent, /승인부탁드립니다/);
  tab(true);
  assert.equal(document.activeElement.textContent, "입찰공고 보러가기");
  tab(false);
  assert.equal(document.activeElement, close);
  await click(button("닫기"));
  assert.equal(closes, 1);
});

for (const scenario of ["번호 없음", "다른 번호", "미인증", "신청 회사 불일치", "조회 실패"]) {
  test("서류함 인증 회사 조회 시 안전한 신청 경로를 유지한다 " + scenario, async t => {
    const { requests } = await attachDocument(t, "document-entry-verified", (url, init, respond) => {
      const path = url.pathname;
      if (scenario === "조회 실패" && path.endsWith("/search")) return Response.json({}, { status: 503 });
      return respond().then(async response => {
        const { data } = await response.clone().json().catch(() => ({}));
        if (scenario === "번호 없음" && data?.extractedFields) return ok({ ...data, extractedFields: null });
        if (path.endsWith("/search") && scenario === "다른 번호") return ok({ content: [{ ...data.content[0], businessNumber: "1111111119" }] });
        if (path.endsWith("/search") && scenario === "미인증") return ok({ content: [{ ...data.content[0], verificationStatus: "UNVERIFIED" }] });
        if (path.endsWith("/membership-application-context") && scenario === "신청 회사 불일치") {
          return ok({ ...data, company: { ...data.company, companyId: 78 } });
        }
        return response;
      });
    });
    assert.match(document.body.textContent, /기존 회사에 소속 신청하기/);
    assert.doesNotMatch(document.body.textContent, /이미 등록된 회사예요|김용찬|김\*찬/);
    if (scenario === "번호 없음") assert.equal(requests().some(r => r.path.includes("/companies/search")), false);
    assert.equal(requests().some(r => r.path === "/api/v1/company-membership-requests" && r.method === "POST"), false);
  });
}

for (const verificationRevoked of [false, true]) {
  test(`서류 삭제는 명시적인 확인 후 한 번만 요청하고 실제 해제 결과(${verificationRevoked})만 한 번 안내한다`, async t => {
    const routes = recordReplacements(t);
    const { CompanyDocumentBox } = await vite.ssrLoadModule("/src/features/company-documents/company-document-box.tsx");
    const { DocumentActions } = await vite.ssrLoadModule("/src/features/company-documents/document-actions.tsx");
    const calls = [];
    let finish;
    t.mock.method(globalThis, "fetch", async (url, init) => {
      if (init.method !== "DELETE") return ok({ content: [], totalElements: 0 });
      calls.push(new URL(url).pathname);
      return new Promise(resolve => { finish = resolve; });
    });
    const root = await mounted(t, React.createElement(DocumentActions, { documentId: "d", verified: false, verificationEvidence: true }));
    const confirm = () => document.querySelector('[role="dialog"] button:not([aria-label])');
    await click(button("지우기"));
    assert.match(document.body.textContent, /미인증 상태로 바뀌어요/);
    await click(button("유지하기"));
    await click(button("지우기"));
    await click(button("닫기"));
    assert.deepEqual(calls, []);
    await click(button("지우기"));
    await click(confirm());
    assert.equal(confirm().disabled, true);
    assert.deepEqual(routes, []);
    await act(async () => finish(ok({ deletedAt: "2026-12-13", purgeAt: "2027-01-13", verificationRevoked })));
    assert.deepEqual(calls, ["/api/v1/company-documents/d"]);
    assert.deepEqual(routes, ["/my/documents"]);
    await act(async () => root.render(React.createElement(CompanyDocumentBox)));
    assert.equal(document.querySelector('[role="status"]').textContent,
      verificationRevoked ? "서류가 삭제되어 미인증 상태로 바뀌었어요!" : "서류가 삭제되었어요!");
    await act(async () => root.render(React.createElement(CompanyDocumentBox, { key: "refresh" })));
    assert.equal(document.querySelector('[role="status"]'), null);
  });
}

test("삭제 직후 목록을 불러오는 도중 서류함을 떠나면 다시 들어와도 삭제 안내가 없다", async t => {
  const { rememberDeletion } = await vite.ssrLoadModule("/src/features/company-documents/document-deletion.ts");
  const { CompanyDocumentBox } = await vite.ssrLoadModule("/src/features/company-documents/company-document-box.tsx");
  let finish;
  t.mock.method(globalThis, "fetch", () => new Promise(resolve => { finish = resolve; }));
  rememberDeletion(42, 77, true);
  const root = await mounted(t, React.createElement(CompanyDocumentBox));
  await act(async () => root.render(null));
  await act(async () => finish(ok({ content: [], totalElements: 0 })));
  await act(async () => root.render(React.createElement(CompanyDocumentBox)));
  await act(async () => finish(ok({ content: [], totalElements: 0 })));
  assert.doesNotMatch(document.body.textContent, /서류가 삭제되어/);
});

test("목록을 불러오는 중에도 같은 계정과 회사에서만 삭제 안내를 한 번 5초 동안 보여 준다", async t => {
  const { rememberDeletion } = await vite.ssrLoadModule("/src/features/company-documents/document-deletion.ts");
  const { CompanyDocumentBox } = await vite.ssrLoadModule("/src/features/company-documents/company-document-box.tsx");
  t.mock.method(globalThis, "fetch", () => new Promise(() => {}));
  const root = await mounted(t, null);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const enter = async (accountId, companyId) => {
    rememberDeletion(accountId, companyId, true);
    const box = React.createElement(CompanyDocumentBox, { key: [accountId, companyId].join("-") });
    await act(async () => root.render(React.createElement(React.StrictMode, null, box)));
  };
  const notices = () => document.querySelectorAll('[role="status"]');
  await enter(41, 77);
  assert.equal(notices().length, 0);
  await enter(42, 78);
  assert.equal(notices().length, 0);
  await enter(42, 77);
  assert.equal(notices().length, 1);
  await act(async () => t.mock.timers.tick(4999));
  assert.match(notices()[0].textContent, /서류가 삭제되어/);
  await act(async () => t.mock.timers.tick(1));
  assert.equal(notices().length, 0);
});

test("권한 확인이 길어져 서류함에 10초 안에 진입하지 못하면 대기 중인 삭제 안내를 버린다", async t => {
  const { rememberDeletion, takeDeletionNotice } = await vite.ssrLoadModule("/src/features/company-documents/document-deletion.ts");
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  rememberDeletion(42, 77, true);
  t.mock.timers.tick(9999);
  assert.equal(takeDeletionNotice(42, 77), "서류가 삭제되어 미인증 상태로 바뀌었어요!");
  rememberDeletion(42, 77, true);
  t.mock.timers.tick(10000);
  assert.equal(takeDeletionNotice(42, 77), undefined);
});

test("기존 개업일이 있는 미인증 회사는 인증 안내와 개업일을 보여 주고 날짜를 고치지 않는다", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-07-31T23:59:59+09:00") });
  const profile = { ...basic(), verificationStatus: "UNVERIFIED", openingDate: "2009-02-03" };
  profileServer(t);
  const fetchProfile = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, init) =>
    new URL(url).pathname.endsWith("/companies/77") ? ok(profile) : fetchProfile(url, init));
  const root = await mounted(t, React.createElement(Controller));
  assert.match(document.body.textContent, /첨부하러가기/);
  const banner = document.querySelector('a[href="/my/documents"][title]');
  assert.match(banner.textContent, /사업자등록증명서를 첨부하여 인증받으면/);
  assert.match(banner.title, /사업자등록증명서가 필요해요. 사업자등록증은 사용할 수 없어요/);
  assert.equal(banner.getAttribute("aria-description"), banner.title);
  assert.match(document.body.textContent, /인증필요/);
  assert.match(document.body.textContent, /2009\.02/);
  await act(async () => root.render(React.createElement(Screen, { view: "edit", data: { ...data(), basic: profile } })));
  const summary = [...document.querySelectorAll("summary")].find(el => el.textContent.includes("2009년"));
  assert.ok(summary, "보존된 개업 연·월을 펼쳐 볼 수 있어야 해요.");
  assert.deepEqual([...summary.children].map(el => el.textContent), ["2009년", "2월"]);
  const details = summary.closest("details");
  assert.equal(details.open, false);
  await click(summary);
  assert.equal(details.open, true);
  assert.match(document.body.textContent, /2009년 2월 3일/);
  assert.match(details.textContent, /사업자 인증 후 수정 가능/);
  assert.equal(document.querySelector('[aria-label="개업 연도"]'), null);
  assert.equal(details.querySelector("input, select, button"), null);
  await click(summary);
  assert.equal(details.open, false);
});

test("개업일이 없는 미인증 회사는 날짜를 채우지 않고 인증 안내를 보여 준다", async t => {
  const profile = { ...basic(), verificationStatus: "UNVERIFIED", openingDate: null };
  await mounted(t, React.createElement(Screen, { view: "edit", data: { ...data(), basic: profile } }));
  assert.match(document.body.textContent, /사업자 인증을 마친 뒤 개업일을 입력할 수 있어요/);
  assert.equal(document.querySelector('[aria-label="개업 연도"]'), null);
});

test("인증 근거 외의 서류 삭제가 통합 검토 또는 번호 충돌로 거절되면 서류함으로 이동하지 않는다", async t => {
  const routes = recordReplacements(t);
  const { DocumentActions } = await vite.ssrLoadModule("/src/features/company-documents/document-actions.tsx");
  const failures = ["COMPANY_MERGE_COMPANY_CHANGE_LOCKED", "C007"];
  t.mock.method(globalThis, "fetch", async () => Response.json({ isSuccess: false, code: failures.shift() }, { status: 409 }));
  await mounted(t, React.createElement(DocumentActions, { documentId: "d", verified: true, verificationEvidence: false }));

  for (const message of [/회사 통합 검토 중/, /사업자등록번호나 인증 정보/]) {
    await click(button("지우기"));
    assert.doesNotMatch(document.body.textContent, /미인증 상태로 바뀌어요/);
    await click(document.querySelector('[role="dialog"] button:not([aria-label])'));
    assert.match(document.querySelector('[role="alert"]').textContent, message);
    assert.deepEqual(routes, []);
    await click(button("유지하기"));
    assert.equal(document.querySelector('[role="alert"]'), null);
  }
});

test("미인증 대시보드는 면허와 공공 인증의 미보유·미확인 응답을 구분한다", async t => {
  const snapshot = data();
  snapshot.basic.verificationStatus = "UNVERIFIED";
  snapshot.capabilities.industries[0].assessments[0].representativeLicense = false;
  snapshot.certifications = { items: [{ type: "WOMEN_OWNED", status: "NO" }] };
  await mounted(t, React.createElement(Screen, { data: snapshot }));
  assert.match(document.body.textContent, /대표면허미보유/);
  assert.match(document.body.textContent, /여성기업해당 없음/);
  assert.match(document.body.textContent, /장애인기업미확인/);
});
