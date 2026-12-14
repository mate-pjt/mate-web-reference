import assert from "node:assert/strict";
import test, { before, after } from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import React, { act, useState } from "react";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const cacheDir = mkdtempSync(path.join(tmpdir(), "mate-company-remediation-"));
let dom, vite, Controller, Screen, Leave, Access, Detail, CapabilityManager, DigitAmount, createRoot;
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
 ({CompanyCapabilityManager:CapabilityManager}=await vite.ssrLoadModule("/src/features/company-profile/company-profile-extra.tsx"));
 ({CompanyDocumentDetail:Detail}=await vite.ssrLoadModule("/src/features/company-documents/company-document-detail.tsx"));
 ({DigitAmountInput:DigitAmount}=await vite.ssrLoadModule("/src/components/ui/digit-amount-input.tsx"));
});
after(async()=>{await vite?.close();dom?.window.close();rmSync(cacheDir,{recursive:true,force:true});});
const ok=data=>Response.json({isSuccess:true,data});
const basic=()=>({companyId:77,companyName:"테스트 회사",businessNumber:"1234567890",representativeName:"대표",verificationStatus:"VERIFIED",address:{baseAddress:"부산광역시 해운대구",detailAddress:"테스트로 3",zipCode:null},telephoneNumber:"051-111-2222",establishedYear:2019,primaryIndustry:{code:"4991",name:"지붕판금"},updatedAt:"2026-10-19T00:00:00Z"});
const capabilities=()=>({asOf:null,representativeStatus:"SELECTED",representativeAssessmentId:"a",unmappedObservationCount:0,industries:[{industryId:8,industryCode:"4991",industryName:"지붕판금",assessments:[{assessmentId:"a",version:1,assessmentSubjectName:"기본 실적",amountKrw:"100",assessmentYear:2025,representativeLicense:false}]}]});
const proposal=version=>({proposalId:"p",version,status:"PENDING",detectedAt:"2026-10-19T00:00:00Z",items:[{itemId:"i",version,status:"PENDING",fieldType:"CAPABILITY_AMOUNT",target:{assessmentSubjectName:"기본 실적"},beforeValue:{amountKrw:"100"},afterValue:{amountKrw:version===1?"200":"300"}}]});
const data=()=>({basic:basic(),capabilities:capabilities(),certifications:{items:[]},preference:null,proposals:[]});
async function mounted(t,element){const div=document.createElement("div");document.body.append(div);const root=createRoot(div);t.after(async()=>{await act(async()=>root.unmount());div.remove()});await act(async()=>root.render(element));await settle();return root;}
async function settle(){await act(async()=>{await new Promise(resolve=>setTimeout(resolve,15))});}
function button(text){const el=[...document.querySelectorAll("button")].find(b=>b.getAttribute("aria-label")===text||b.textContent.trim()===text||b.textContent.includes(text));assert.ok(el,`button missing ${text}`);return el;}
async function click(el){await act(async()=>el.dispatchEvent(new window.MouseEvent("click",{bubbles:true})));await settle();}
function profileServer(t,{decision,contact,partial=false,dataStatuses}={}){let p=1;let basicReads=0;let certReads=0;t.mock.method(globalThis,"fetch",async(url,init={})=>{const path=new URL(url).pathname;if(path.endsWith("/decisions")){p=2;return decision?.(JSON.parse(init.body))??ok({proposal:proposal(2),conflictReason:null});}if(path.endsWith("/contact-information"))return contact?.(JSON.parse(init.body))??ok({telephoneNumber:"new"});if(path.endsWith("/companies/77")){basicReads++;return ok({...basic(),telephoneNumber:basicReads>1?"051-999-8888":basic().telephoneNumber});}if(path.endsWith("construction-capability-assessments"))return ok(capabilities());if(path.endsWith("public-certifications"))return partial && certReads++===0 ? Response.json({isSuccess:false},{status:503}) : ok({items:[]});if(path.endsWith("bid-notice-preferences"))return ok({preferredBidNoticeAmountRange:null});if(path.endsWith("profile-change-proposals"))return ok({items:[proposal(p)],page:0,size:2,totalPages:1,totalElements:1});if(path.endsWith("public-procurement-performances"))return ok({fromYear:2021,toYear:2026,items:[]});if(path.endsWith("profile-data-statuses"))return dataStatuses?.()??ok({constructionCapability:"NONE",publicCertification:"NONE",publicProcurementPerformance:"NONE"});throw new Error(path)});return ()=>basicReads;}

test("company detail shows one server-decided data status next to capability, certification and performance",async t=>{
 const responses=[ok({constructionCapability:"COLLECTING",publicCertification:"NEW_DATA_PENDING",publicProcurementPerformance:"FETCH_FAILED"}),ok({constructionCapability:"NO_DATA_THIS_YEAR",publicCertification:"NONE",publicProcurementPerformance:"NONE"})];
 profileServer(t,{dataStatuses:()=>responses.shift()});
 await mounted(t,React.createElement(Controller,{view:"detail"}));
 const badges=()=>[...document.querySelectorAll("[data-data-status]")].map(el=>{const owner=el.closest("h2")??(el.parentElement.tagName==="SPAN"?el.parentElement.parentElement:el.parentElement);return [owner.textContent.replace(el.textContent,""),el.textContent];});
 assert.deepEqual(badges(),[["25년 시공능력평가액","수집 중"],["공공 인증","새 자료 도착"],["공공조달 공사실적","조회 실패"]]);
 // 제안을 결정하면 회사 정보를 다시 읽고, 자료 상태도 서버 값으로 다시 맞춘다.
 await click(button("확인하기"));await click(document.querySelector('[role="dialog"] label input'));await click(button("선택한 정보 업데이트"));
 assert.deepEqual(badges(),[["25년 시공능력평가액","올해 자료 없음"]]);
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

test("capability proposals disclose year and representative-license changes even when the amount is unchanged",async t=>{
 const profile=data(),p=proposal(1);
 p.items=[
  {...p.items[0],itemId:"year",target:{assessmentSubjectName:"연도만 변경"},beforeValue:{amountKrw:"100",assessmentYear:2025,representativeLicense:false},afterValue:{amountKrw:"100",assessmentYear:2026,representativeLicense:false}},
  {...p.items[0],itemId:"license",target:{assessmentSubjectName:"면허만 변경"},beforeValue:{amountKrw:"99999999999999999999",assessmentYear:null,representativeLicense:null},afterValue:{amountKrw:"99999999999999999999",assessmentYear:2026,representativeLicense:true}},
 ];profile.proposals=[p];const decisions=[];
 await mounted(t,React.createElement(Screen,{data:profile,view:"detail",updatesOpen:true,onDecide:async(...args)=>decisions.push(args)}));
 const labels=[...document.querySelectorAll('[role="dialog"] label')];
 assert.match(labels[0].textContent,/평가연도 2025년2026년/);assert.match(labels[0].textContent,/대표면허 미해당/);
 assert.match(labels[1].textContent,/평가연도 미확인2026년/);assert.match(labels[1].textContent,/대표면허 미확인해당/);
 assert.match(labels[1].textContent,/99,999,999,999,999,999,999/);
 await click(labels[0].querySelector('input'));await click(labels[1].querySelector('input'));await click(button("선택한 정보 업데이트"));
 assert.deepEqual(decisions.map(([,ids,decision])=>({ids,decision})),[{ids:["year","license"],decision:"ACCEPT"}]);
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
async function pick(label,option){await click(document.querySelector(`button[aria-label="${label}"]`));await click([...document.querySelectorAll('[role="option"]')].find(o=>o.textContent.trim()===option));}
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
    await finishRequest(pending, ok(capabilities()));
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

test("direct editing requires the Figma confirmation and keeps fixture navigation isolated",async t=>{
 globalThis.__companyNavigation=[];window.history.replaceState(null,"","/preview/live/my/company?state=company");
 t.after(()=>{delete globalThis.__companyNavigation;window.history.replaceState(null,"","/my/company")});
 const profile=data();profile.basic.verificationStatus="UNVERIFIED";
 await mounted(t,React.createElement(Screen,{data:profile,view:"detail"}));
 await click(button("직접 편집"));assert.equal(globalThis.__companyNavigation.length,0);
 assert.match(document.querySelector('[role="dialog"]').textContent,/회사 정보를 직접 입력할까요/);
 await click(button("다음에 하기"));assert.equal(document.querySelector('[role="dialog"]'),null);assert.equal(globalThis.__companyNavigation.length,0);
 await click(button("직접 편집"));await click(button("직접 입력하기"));
 assert.deepEqual(globalThis.__companyNavigation,["/preview/live/my/company/edit?state=company"]);
});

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
