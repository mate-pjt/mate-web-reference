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
 "@/features/team-preview/company-team-access": 'export function useCompanyTeamSession(){return globalThis.__companySession}',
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

test("saving an unchanged company returns to detail without a write",async t=>{
 const routes=recordReplacements(t);profileServer(t);const read=globalThis.fetch;let writes=0;
 t.mock.method(globalThis,"fetch",async(url,init={})=>{if(init.method==="PATCH")writes++;return read(url,init);});
 await mounted(t,React.createElement(Controller,{view:"edit"}));await click(button("저장하기"));assert.equal(writes,0);assert.deepEqual(routes,["/my/company"]);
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
 await mounted(t,React.createElement(Controller,{view:"edit"}));await choosePhoto(photoFile());
 const saveButton=()=>[...document.querySelectorAll('button[type="submit"]')].find(b=>b.textContent.includes("저장"));
 assert.equal(saveButton().disabled,true);
 await act(async()=>finish());for(let i=0;i<5;i++)await settle();
 assert.equal(saveButton().disabled,false);
});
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
  await mounted(t, React.createElement(CompanyDocumentRegistrationClient, { accessToken: "test", accountId: 42 }));
  assert.ok(document.querySelector('a[href="/auth/company/register"]'));
  const file = { name: "보관.pdf", type: "application/pdf", size: 60 };
  const input = document.querySelector('input[type="file"]');
  Object.defineProperty(input, "files", { value: { item: () => file } });
  await act(async () => input.dispatchEvent(new window.Event("change", { bubbles: true })));
  await click(button("뒤로가기"));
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
  for (const label of ["다음", "다음", "네, 대표자예요", "상관없어요!", "회사 등록하기"]) await click(button(label));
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

test("서류함 등록 후 수기 실적 저장 실패를 복구한 다음에만 인증된 목록을 다시 불러온다", async t => {
  const saving = Promise.withResolvers();
  let attempts = 0;
  const { requests } = await attachDocument(t, "documents-empty", url => {
    if (url.pathname.endsWith("/construction-capability-assessments") && ++attempts === 1) return saving.promise;
  });
  for (const label of ["다음", "직접 수정하기", "다음", "네, 대표자예요", "상관없어요!", "회사 등록하기"]) await click(button(label));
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
    for (const label of ["다음", "직접 수정하기", "다음", "네, 대표자예요", "상관없어요!", "회사 등록하기"]) await click(button(label));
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
