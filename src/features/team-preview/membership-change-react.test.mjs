import assert from "node:assert/strict";
import path from "node:path";
import test, { before, after } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
let vite, dom, Editor, Access;
const modules = {
  "next/link": `import React from 'react'; export default function Link({children,...props}) {return React.createElement('a',props,children);}`,
  "next/image": `import React from 'react'; export default function Image(props) {return React.createElement('img',props);}`,
  "@/components/ui/select": `import React from 'react'; export function Select({ariaLabel,disabled,options,onValueChange,value}) {return React.createElement('select', {'aria-label':ariaLabel,disabled,value,onChange:e=>onValueChange(e.target.value)},options.map(o=>React.createElement('option',{key:o.value,value:o.value},o.label)));}`,
  "./company-team-access": `export function useCompanyTeamSession(){return globalThis.__changeTeam;}`,
  "@/features/auth/session/auth-session-provider": `export function useAuthSession(){return globalThis.__changeAuth;}`,
};
before(async () => {
  dom = new JSDOM("<html><body><div id='root'></div></body></html>", {url:"http://localhost/my/team/change-requests"});
  for (const name of ["window","document","HTMLElement","HTMLInputElement","Event","MouseEvent"]) Object.defineProperty(globalThis,name,{configurable:true,value:name === "window" ? dom.window : name === "document" ? dom.window.document : dom.window[name]});
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vite = await createServer({root:rootDir,appType:"custom",logLevel:"silent",resolve:{alias:[...Object.keys(modules).map(source=>({find:source,replacement:`virtual:change:${source}`})),{find:"@",replacement:path.join(rootDir,"src")}]},server:{middlewareMode:true},plugins:[{name:"change-test",enforce:"pre",resolveId(source){return source.startsWith("virtual:change:") ? `\0${source}` : null;},load(id){return id.startsWith("\0virtual:change:") ? modules[id.slice("\0virtual:change:".length)] : null;}}]});
  ({MemberPermissionPreviewConnected:Editor} = await vite.ssrLoadModule("/src/features/team-preview/member-permission-preview.tsx"));
  ({MembershipChangeAccess:Access} = await vite.ssrLoadModule("/src/features/team-preview/membership-change-requests.tsx"));
});
after(async () => { await vite?.close(); dom?.window.close(); });
const definitions={catalogVersion:"v1",categories:[{code:"TEAM",name:"팀 관리",permissions:[{code:"VIEW",name:"회사 조회",description:"조회"},{code:"MANAGE",name:"회사 관리",description:"관리"}]}],presets:[{role:"VIEWER",permissionCodes:["VIEW"]},{role:"AGENT",permissionCodes:["VIEW"]},{role:"ADMIN",permissionCodes:["VIEW","MANAGE"]}]};
const positions=[{id:1,version:1,name:"대표자",type:"REPRESENTATIVE",system:true},{id:8,version:1,name:"사원",type:"CUSTOM",system:false},{id:9,version:1,name:"과장",type:"CUSTOM",system:false}];
const member=()=>({membershipId:2,accountId:41,displayName:"동의 대상",contactEmail:"target@example.test",positionId:8,positionName:"사원",positionType:"CUSTOM",role:"ADMIN",permissions:["VIEW","MANAGE"],version:7,capabilities:{canChangePosition:false,canChangePermissions:false,canRemove:false,canRequestPositionChange:true,canRequestPermissionChange:true,canRequestRemoval:true,canSelfDemote:false,canAppointSelfRepresentative:false}});
const request=()=>({changeRequestId:31,companyId:77,targetMembershipId:2,kind:"POSITION",status:"PENDING",requestVersion:1,expectedMembershipVersion:7,issuerAccountId:42,issuerName:"담당자",beforePosition:positions[1],beforePermissionCodes:["VIEW","MANAGE"],proposedPosition:positions[0],proposedPermissionCodes:["VIEW","MANAGE"],proposedMembershipStatus:"ACTIVE",createdAt:"2026-09-08T00:00:00Z",processedAt:null,processedBy:null,invalidationReason:null,appliedMembershipVersion:null,capabilities:{canAccept:true,canReject:true,canCancel:false,blockingReason:null}});
function success(data){return {ok:true,status:200,json:async()=>({isSuccess:true,data})};}
function failure(status,code){return {ok:false,status,json:async()=>({isSuccess:false,code,message:code})};}
function setup(handler){
  const calls=[]; const old=globalThis.fetch;
  globalThis.__changeTeam={accountId:42,companyId:77,accessToken:"token",refreshContext:async()=>{}};
  globalThis.__changeAuth={status:"authenticated",authentication:{account:{id:41},accessToken:"token",companyContext:null},refreshAuthentication:async()=>({accessToken:"token",companyContext:null})};
  globalThis.fetch=async(url,init={})=>{const pathname=new URL(url).pathname;calls.push({pathname,init}); const custom=await handler?.(pathname,init,calls);if(custom)return custom;if(pathname.endsWith("company-permission-definitions"))return success(definitions);if(pathname.endsWith("/positions"))return success(positions);if(pathname.endsWith("/members/2"))return success(member());if(pathname.endsWith("membership-change-requests"))return success({content:[],page:0,size:20,totalElements:0,totalPages:0});if(pathname.endsWith("/31"))return success(request());throw Error(`Unexpected ${pathname}`);};
  document.getElementById("root").replaceChildren();const root=createRoot(document.getElementById("root"));
  return {root,calls,async dispose(){await act(async()=>root.unmount());globalThis.fetch=old;}};
}
const tick=()=>new Promise(r=>setTimeout(r,0));
async function render(root,component,props={}){await act(async()=>{root.render(React.createElement(component,props));await tick();await tick();});}
function button(text){const found=[...document.querySelectorAll("button")].find(el=>(el.textContent.trim()===text||el.getAttribute("aria-label")===text));assert.ok(found,`missing button ${text}: ${document.body.textContent}`);return found;}
async function click(el){await act(async()=>{el.dispatchEvent(new window.MouseEvent("click",{bubbles:true}));await tick();await tick();});}
async function position(id){await act(async()=>{const select=document.querySelector("select[aria-label='직급']");select.value=String(id);select.dispatchEvent(new window.Event("change",{bubbles:true}));await tick();});}

test("ambiguous create retains identical key/version/proposal and pending never applies member optimistically",async()=>{
  let creates=0;
  const ctx=setup((p)=>{if(p.endsWith("/2/change-requests")){creates++;if(creates===1)throw new TypeError("response lost");return success({outcome:"REUSED",request:request(),membership:null});}});
  try{await render(ctx.root,Editor,{memberId:2});await position(1);await click(button("직급 저장"));assert.equal(creates,1);assert.equal(document.querySelector("select").disabled,true);await click(button("같은 요청 재시도"));assert.equal(creates,2);const payloads=ctx.calls.filter(c=>c.pathname.endsWith("/2/change-requests")).map(c=>JSON.parse(c.init.body));assert.deepEqual(payloads[0],payloads[1]);assert.equal(payloads[0].expectedMembershipVersion,7);assert.equal(payloads[0].positionId,1);assert.match(document.body.textContent,/대상자의 수락을 기다립니다/);assert.match(document.body.textContent,/현재 직급\s*사원/);}finally{await ctx.dispose();}
});

test("combined DIRECT classification never becomes two partial PATCHes",async()=>{
  const ctx=setup((p)=>p.endsWith("/2/change-requests")?failure(409,"CMC007"):null);
  try{await render(ctx.root,Editor,{memberId:2});await position(9);await click(document.querySelector("button[aria-label='회사 관리']"));await click(button("직급과 권한 함께 요청"));assert.match(document.body.textContent,/각각 저장/);assert.equal(ctx.calls.some(c=>c.init.method==="PATCH"),false);}finally{await ctx.dispose();}
});

test("auth-only removal receipt survives ended membership and shows server permission names",async()=>{
  const ctx=setup(p=>p.endsWith("/31")?success({...request(),kind:"REMOVE",status:"APPLIED",proposedMembershipStatus:"REMOVED",proposedPosition:null,proposedPermissionCodes:null,appliedMembershipVersion:8,capabilities:{canAccept:false,canReject:false,canCancel:false,blockingReason:null}}):null);
  try{await render(ctx.root,Access,{requestId:31});assert.match(document.body.textContent,/적용 완료/);assert.match(document.body.textContent,/회사 조회/);assert.match(document.body.textContent,/회사 소속 종료/);assert.equal(ctx.calls.some(c=>c.pathname.endsWith("memberships/me")),false);assert.equal(document.querySelector("a[href='/auth/company']"),null);}finally{await ctx.dispose();}
});

test("LAST_ADMIN_REQUIRED permits reject, and revoked detail clears stale actions",async()=>{
  let reads=0; const ctx=setup(p=>p.endsWith("/31")?(++reads===1?success({...request(),capabilities:{canAccept:false,canReject:true,canCancel:false,blockingReason:"LAST_ADMIN_REQUIRED"}}):failure(404,"CMC001")):null);
  try{await render(ctx.root,Access,{requestId:31});assert.match(document.body.textContent,/마지막 관리자/);assert.equal(button("거절").disabled,false);await click(button("최신 상태 다시 확인"));assert.match(document.body.textContent,/조회할 수 없습니다/);assert.equal([...document.querySelectorAll("button")].some(el=>el.textContent==="거절"),false);}finally{await ctx.dispose();}
});

test("self ADMIN permission demotion uses dedicated route and omits position for nonrepresentative",async()=>{
  const ctx=setup((p)=>{if(p.endsWith("/members/2"))return success({...member(),accountId:42,capabilities:{...member().capabilities,canRequestPermissionChange:false,canRequestPositionChange:false,canSelfDemote:true,canAppointSelfRepresentative:true}});if(p.endsWith("self-demotion"))return success({status:"ACTIVE"});});
  try{await render(ctx.root,Editor,{memberId:2});await click(document.querySelector("button[aria-label='회사 관리']"));await click(button("권한 저장"));const demotion=ctx.calls.find(c=>c.pathname.endsWith("self-demotion"));assert.ok(demotion);assert.deepEqual(JSON.parse(demotion.init.body),{expectedVersion:7,permissionCodes:["VIEW"]});assert.equal(ctx.calls.some(c=>c.pathname.endsWith("/permissions")),false);}finally{await ctx.dispose();}
});


test("full member page derives breadcrumb from response and shows position save only after editing", async () => {
  const ctx = setup();
  try {
    await render(ctx.root, Editor, { memberId: 2, fullPage: true });
    assert.match(document.querySelector('nav[aria-label="현재 위치"]').textContent, /동의 대상님 정보/);
    assert.equal([...document.querySelectorAll("button")].some(b => b.textContent.trim() === "직급 저장"), false);
    await position(9); assert.equal(button("직급 저장").disabled, false);
    await position(8); assert.equal([...document.querySelectorAll("button")].some(b => b.textContent.trim() === "직급 저장"), false);
    assert.equal(ctx.calls.filter(c => c.pathname.endsWith("/members/2")).length, 1);
    assert.equal(ctx.calls.some(c => c.init.method && c.init.method !== "GET"), false);
  } finally { await ctx.dispose(); }
});
