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
  "./company-team-access": `export function useCompanyTeamSession(){return globalThis.__independentTeam;}`,
  "@/features/auth/session/auth-session-provider": `export function useAuthSession(){return globalThis.__independentAuth;}`,
};
before(async () => {
  dom = new JSDOM("<html><body><div id='root'></div></body></html>", {url:"http://localhost/my/team/change-requests"});
  for (const name of ["window","document","HTMLElement","HTMLInputElement","Event","MouseEvent"]) Object.defineProperty(globalThis,name,{configurable:true,value:name === "window" ? dom.window : name === "document" ? dom.window.document : dom.window[name]});
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vite = await createServer({root:rootDir,appType:"custom",logLevel:"silent",resolve:{alias:[...Object.keys(modules).map(source=>({find:source,replacement:`virtual:independent:${source}`})),{find:"@",replacement:path.join(rootDir,"src")}]},server:{middlewareMode:true},plugins:[{name:"independent-change-test",enforce:"pre",resolveId(source){return source.startsWith("virtual:independent:") ? `\0${source}` : null;},load(id){return id.startsWith("\0virtual:independent:") ? modules[id.slice("\0virtual:independent:".length)] : null;}}]});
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
  globalThis.__independentTeam={accountId:42,companyId:77,accessToken:"token",refreshContext:async()=>{}};
  globalThis.__independentAuth={status:"authenticated",authentication:{account:{id:41},accessToken:"token",companyContext:null},refreshAuthentication:async()=>({accessToken:"token",companyContext:null})};
  globalThis.fetch=async(url,init={})=>{const pathname=new URL(url).pathname;calls.push({pathname,init}); const custom=await handler?.(pathname,init,calls);if(custom)return custom;if(pathname.endsWith("company-permission-definitions"))return success(definitions);if(pathname.endsWith("/positions"))return success(positions);if(pathname.endsWith("/members/2"))return success(member());if(pathname.endsWith("membership-change-requests"))return success({content:[],page:0,size:20,totalElements:0,totalPages:0});if(pathname.endsWith("/31"))return success(request());throw Error(`Unexpected ${pathname}`);};
  document.getElementById("root").replaceChildren();const root=createRoot(document.getElementById("root"));
  return {root,calls,async dispose(){await act(async()=>root.unmount());globalThis.fetch=old;}};
}
const tick=()=>new Promise(r=>setTimeout(r,0));
async function render(root,component,props={}){await act(async()=>{root.render(React.createElement(component,props));await tick();await tick();});}
function button(text){const found=[...document.querySelectorAll("button")].find(el=>(el.textContent.trim()===text||el.getAttribute("aria-label")===text));assert.ok(found,`missing button ${text}: ${document.body.textContent}`);return found;}
async function click(el){await act(async()=>{el.dispatchEvent(new window.MouseEvent("click",{bubbles:true}));await tick();await tick();});}
async function position(id){await act(async()=>{const select=document.querySelector("select[aria-label='직급']");select.value=String(id);select.dispatchEvent(new window.Event("change",{bubbles:true}));await tick();});}

// Independent cases derived from Backend request capabilities and immutable command contracts.
test("decision transport failure freezes original version and exact intent until explicit retry",async()=>{
  let writes=0; let finish; let terminal=false;
  const ctx=setup((p)=>{
    if(p.endsWith('/decisions')) {writes++;if(writes===1)return new Promise(resolve=>{finish=()=>resolve(failure(503,'SERVICE_UNAVAILABLE'));});terminal=true;return success({...request(),status:'REJECTED',requestVersion:8,capabilities:{canAccept:false,canReject:false,canCancel:false,blockingReason:null}});}
    if(p.endsWith('/31'))return success({...request(),requestVersion:7,...(terminal?{status:'REJECTED',capabilities:{canAccept:false,canReject:false,canCancel:false,blockingReason:null}}:{})});
  });
  try {
    await render(ctx.root,Access,{requestId:31});await click(button('거절'));
    assert.equal(writes,1);assert.match(document.body.textContent,/동의 대기/);assert.equal(button('거절').disabled,true);
    await click(button('거절'));assert.equal(writes,1);
    await act(async()=>{finish();await tick();await tick();});
    assert.equal(button('최신 상태 다시 확인').disabled,true);assert.equal(button('거절').disabled,true);
    await click(button('같은 결정 재시도'));
    const commands=ctx.calls.filter(c=>c.pathname.endsWith('/decisions')).map(c=>JSON.parse(c.init.body));
    assert.deepEqual(commands[0],commands[1]);assert.equal(commands[0].decision,'REJECT');assert.equal(commands[0].expectedRequestVersion,7);assert.match(commands[0].requestKey,/^[0-9a-f-]{36}$/i);
    assert.doesNotMatch(document.body.textContent,/같은 결정 재시도/);
  } finally {await ctx.dispose();}
});

for(const status of [403,404])test(`refresh ${status} discards previously readable snapshot and all decision actions`,async()=>{
  let reads=0;const ctx=setup(p=>p.endsWith('/31')?(++reads===1?success(request()):failure(status,status===404?'CMC001':'CM003')):null);
  try{await render(ctx.root,Access,{requestId:31});assert.ok(button('거절'));await click(button('최신 상태 다시 확인'));assert.equal(document.querySelector('input[type=checkbox]'),null);assert.equal(document.body.textContent.includes('변경 전'),false);assert.equal([...document.querySelectorAll('button')].some(b=>['거절','수락하여 적용','요청 취소'].includes(b.textContent.trim())),false);}finally{await ctx.dispose();}
});

for(const code of ['CMC003','CMC006'])test(`${code} decision conflict reloads invalidation and removes stale controls`,async()=>{
  let invalid=false;const ctx=setup(p=>{if(p.endsWith('/decisions')){invalid=true;return failure(409,code);}if(p.endsWith('/31')&&invalid)return success({...request(),status:'INVALIDATED',invalidationReason:'PROPOSED_POSITION_CHANGED',capabilities:{canAccept:false,canReject:false,canCancel:false,blockingReason:'PROPOSED_POSITION_CHANGED'}});});
  try{await render(ctx.root,Access,{requestId:31});await click(button('거절'));assert.match(document.body.textContent,/무효/);assert.match(document.body.textContent,/제안 직급 정의가 변경/);assert.equal([...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='거절'),false);assert.equal(ctx.calls.filter(c=>c.pathname.endsWith('/decisions')).length,1);}finally{await ctx.dispose();}
});

test("company lock capabilities override target identity and disable all decision paths",async()=>{
  const ctx=setup(p=>p.endsWith('/31')?success({...request(),capabilities:{canAccept:false,canReject:false,canCancel:false,blockingReason:'COMPANY_CHANGE_LOCKED'}}):null);
  try{await render(ctx.root,Access,{requestId:31});assert.match(document.body.textContent,/일시적으로 잠겨/);assert.equal(document.querySelector('input'),null);assert.equal([...document.querySelectorAll('button')].some(b=>['거절','수락하여 적용','요청 취소'].includes(b.textContent.trim())),false);}finally{await ctx.dispose();}
});

test("pending conflict requires explicit cancel and cancellation retry preserves original key/version",async()=>{
  let pending=false,cancels=0;
  const managerRequest=()=>({...request(),requestVersion:6,capabilities:{canAccept:false,canReject:false,canCancel:true,blockingReason:null}});
  const ctx=setup(p=>{
    if(p.endsWith('/2/change-requests')){pending=true;return failure(409,'CMC004');}
    if(p.endsWith('/cancellations')){cancels++;if(cancels===1)throw new TypeError('lost cancellation response');pending=false;return success({...managerRequest(),status:'CANCELED'});}
    if(p.endsWith('/membership-change-requests'))return success({content:pending?[managerRequest()]:[],page:0,size:20,totalElements:pending?1:0,totalPages:pending?1:0});
  });
  try{await render(ctx.root,Editor,{memberId:2});await position(1);await click(button('직급 저장'));assert.match(document.body.textContent,/명시적으로 취소/);assert.equal(cancels,0);assert.equal(ctx.calls.filter(c=>c.pathname.endsWith('/2/change-requests')).length,1);await click(button('기존 요청 취소'));assert.equal([...document.querySelectorAll('button')].some(b => b.textContent.trim() === '직급 저장' && !b.disabled), false);await click(button('기존 요청 취소 재시도'));const payloads=ctx.calls.filter(c=>c.pathname.endsWith('/cancellations')).map(c=>JSON.parse(c.init.body));assert.deepEqual(payloads[0],payloads[1]);assert.equal(payloads[0].expectedRequestVersion,6);assert.equal(ctx.calls.filter(c=>c.pathname.endsWith('/2/change-requests')).length,1);assert.match(document.body.textContent,/기존 요청을 취소했습니다/);}finally{await ctx.dispose();}
});

test("accepted removal refreshes new company permissions without reading old target under new company",async()=>{
  let applied=false,refreshes=0;
  const receipt=()=>({...request(),kind:'REMOVE',proposedPosition:null,proposedPermissionCodes:null,proposedMembershipStatus:'REMOVED',...(applied?{status:'APPLIED',appliedMembershipVersion:8,capabilities:{canAccept:false,canReject:false,canCancel:false,blockingReason:null}}:{})});
  const ctx=setup(p=>{if(p.endsWith('/decisions')){applied=true;return success(receipt());}if(p.endsWith('/31'))return success(receipt());if(p.includes('/companies/88/'))return success({});});
  globalThis.__independentAuth.refreshAuthentication=async()=>{refreshes++;return {accessToken:'new-token',companyContext:{companyId:88}};};
  try{await render(ctx.root,Access,{requestId:31});await click(document.querySelector('input[type=checkbox]'));await click(button('수락하여 적용'));assert.equal(refreshes,1);assert.match(document.body.textContent,/대상 소속 #2/);assert.match(document.body.textContent,/적용 완료/);assert.ok(ctx.calls.some(c=>c.pathname.includes('/companies/88/')&&c.init.headers.Authorization==='Bearer new-token'));assert.equal(ctx.calls.some(c=>c.pathname.includes('/members/2')),false);}finally{await ctx.dispose();}
});

test("history keeps original target and removed catalog leaf without current company",async()=>{
  const ctx=setup(p=>p.endsWith('/31')?success({...request(),status:'APPLIED',beforePermissionCodes:['HISTORICAL_REMOVED_PERMISSION'],beforePosition:{...positions[1],name:'삭제된 과거 직급'},capabilities:{canAccept:false,canReject:false,canCancel:false,blockingReason:null}}):null);
  try{await render(ctx.root,Access,{requestId:31});assert.match(document.body.textContent,/HISTORICAL_REMOVED_PERMISSION/);assert.match(document.body.textContent,/삭제된 과거 직급/);assert.match(document.body.textContent,/대상 소속 #2/);assert.equal(ctx.calls.some(c=>c.pathname.includes('/companies/')),false);}finally{await ctx.dispose();}
});

test("editor backend capability denial overrides ADMIN role and leaf preset",async()=>{
  const ctx=setup(p=>p.endsWith('/members/2')?success({...member(),role:'ADMIN',capabilities:{canChangePosition:false,canChangePermissions:false,canRemove:false,canRequestPositionChange:false,canRequestPermissionChange:false,canRequestRemoval:false,canSelfDemote:false,canAppointSelfRepresentative:false}}):null);
  try{await render(ctx.root,Editor,{memberId:2});assert.equal(document.querySelector('select').disabled,true);assert.equal([...document.querySelectorAll('button')].some(button=>button.getAttribute('aria-label')==='권한 저장'),false);assert.ok([...document.querySelectorAll('button[role=checkbox]')].every(button=>button.disabled));assert.equal([...document.querySelectorAll('button')].some(b => b.textContent.trim() === '직급 저장' && !b.disabled), false);assert.equal([...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='내보내기 진행'),false);assert.equal(ctx.calls.some(c=>c.init.method&&c.init.method!=='GET'),false);}finally{await ctx.dispose();}
});

test("self combined representative appointment and permission loss never silently submits permission-only demotion",async()=>{
  const ctx=setup(p=>{
    if(p.endsWith('/members/2'))return success({...member(),accountId:42,capabilities:{...member().capabilities,canRequestPermissionChange:false,canRequestPositionChange:false,canSelfDemote:true,canAppointSelfRepresentative:true}});
    if(p.endsWith('/self-demotion'))return success({status:'ACTIVE'});
  });
  try{
    await render(ctx.root,Editor,{memberId:2});
    await position(1);
    await click(document.querySelector("button[aria-label='회사 관리']"));
    const combined=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='직급과 권한 함께 요청');
    if(combined)await click(combined);
    assert.deepEqual(ctx.calls.filter(c=>['POST','PATCH','DELETE'].includes(c.init.method)),[], 'unsupported combined self intent must not silently discard requested representative position');
  }finally{await ctx.dispose();}
});

test("self representative can combine ordinary position with permission loss using complete demotion command",async()=>{
  const ctx=setup(p=>{
    if(p.endsWith('/members/2'))return success({...member(),accountId:42,positionId:1,positionName:'대표자',positionType:'REPRESENTATIVE',capabilities:{...member().capabilities,canRequestPermissionChange:false,canRequestPositionChange:false,canSelfDemote:true,canAppointSelfRepresentative:false}});
    if(p.endsWith('/self-demotion'))return success({status:'ACTIVE'});
  });
  try{await render(ctx.root,Editor,{memberId:2});await position(8);await click(document.querySelector("button[aria-label='회사 관리']"));await click(button('직급과 권한 함께 요청'));const mutation=ctx.calls.find(c=>c.pathname.endsWith('/self-demotion'));assert.ok(mutation);assert.deepEqual(JSON.parse(mutation.init.body),{expectedVersion:7,positionId:8,permissionCodes:['VIEW']});}finally{await ctx.dispose();}
});

test("self representative appointment alone retains dedicated position mutation",async()=>{
  const ctx=setup(p=>{
    if(p.endsWith('/members/2'))return success({...member(),accountId:42,capabilities:{...member().capabilities,canRequestPermissionChange:false,canRequestPositionChange:false,canSelfDemote:true,canAppointSelfRepresentative:true}});
    if(p.endsWith('/position'))return success({status:'ACTIVE'});
  });
  try{await render(ctx.root,Editor,{memberId:2});await position(1);await click(button('직급 저장'));const mutation=ctx.calls.find(c=>c.init.method==='PATCH');assert.ok(mutation);assert.equal(mutation.pathname,'/api/v1/company-memberships/2/position');assert.deepEqual(JSON.parse(mutation.init.body),{expectedVersion:7,positionId:1});assert.equal(ctx.calls.some(c=>c.pathname.endsWith('/self-demotion')),false);}finally{await ctx.dispose();}
});

test("terminal APPLIED create replay refreshes actual member and reports applied outcome",async()=>{
  let creates=0,applied=false,refreshes=0;
  const ctx=setup(p=>{
    if(p.endsWith('/2/change-requests')){creates++;if(creates===1)throw new TypeError('lost response');applied=true;return success({outcome:'REUSED',request:{...request(),status:'APPLIED',appliedMembershipVersion:8,capabilities:{canAccept:false,canReject:false,canCancel:false,blockingReason:null}},membership:null});}
    if(p.endsWith('/members/2')&&applied)return success({...member(),positionId:1,positionName:'대표자',positionType:'REPRESENTATIVE',version:8});
  });
  globalThis.__independentTeam.refreshContext=async()=>{refreshes++;};
  try{await render(ctx.root,Editor,{memberId:2});await position(1);await click(button('직급 저장'));await click(button('같은 요청 재시도'));assert.equal(document.querySelector("select[aria-label='직급']").value,"1");assert.equal(document.querySelector("select[aria-label='직급'] option:checked").textContent,"대표자");assert.doesNotMatch(document.body.textContent,/Invalid Date/);assert.doesNotMatch(document.body.textContent,/수락을 기다립니다/);assert.equal(refreshes,1);await position(9);await click(button('직급 저장'));const latestCreate=ctx.calls.filter(c=>c.pathname.endsWith('/2/change-requests')).at(-1);assert.equal(JSON.parse(latestCreate.init.body).expectedMembershipVersion,8);assert.equal(JSON.parse(latestCreate.init.body).positionId,9);}finally{await ctx.dispose();}
});

test("late failed refresh cannot hide immutable decision recovery after ambiguous mutation",async()=>{
  let reads=0,failRefresh;const ctx=setup(p=>{
    if(p.endsWith('/31')){reads++;if(reads===2)return new Promise(resolve=>{failRefresh=()=>resolve(failure(500,'UNAVAILABLE'));});}
    if(p.endsWith('/decisions'))return failure(503,'UNAVAILABLE');
  });
  try{await render(ctx.root,Access,{requestId:31});await click(button('최신 상태 다시 확인'));const reject=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='거절');if(reject&&!reject.disabled){await click(reject);await act(async()=>{failRefresh();await tick();await tick();});assert.ok(button('같은 결정 재시도'));}else{await act(async()=>{failRefresh();await tick();await tick();});assert.equal(ctx.calls.some(c=>c.pathname.endsWith('/decisions')),false);}}finally{await ctx.dispose();}
});

test("token refresh cannot strand uncertain cancellation when pending list becomes empty",async()=>{
  let pending=true;const ctx=setup(p=>{
    if(p.endsWith('/membership-change-requests'))return success({content:pending?[{...request(),capabilities:{canAccept:false,canReject:false,canCancel:true,blockingReason:null}}]:[],page:0,size:20,totalElements:pending?1:0,totalPages:pending?1:0});
    if(p.endsWith('/cancellations')){pending=false;throw new TypeError('lost response after cancel');}
  });
  try{await render(ctx.root,Editor,{memberId:2});await click(button('기존 요청 취소'));globalThis.__independentTeam={...globalThis.__independentTeam,accessToken:'refreshed-token'};await render(ctx.root,Editor,{memberId:2});assert.ok(button('기존 요청 취소 재시도'));}finally{await ctx.dispose();}
});
