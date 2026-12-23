import assert from "node:assert/strict";
import path from "node:path";
import test, { before, after } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
let vite, dom, Editor, Access, Members, Preview;
const modules = {
  "next/navigation": `export function useRouter() { return {replace: path => globalThis.__changeTeam.paths.push(path)}; }`,
  "@/components/ui/toast": `export function showToast(message) { globalThis.__changeTeam.messages.push(message); }`,
  "next/link": `import React from 'react'; export default function Link({children,...props}) {return React.createElement('a',props,children);}`,
  "next/image": `import React from 'react'; export default function Image({unoptimized, ...props}) {return React.createElement('img',props);}`,
  "@/components/ui/select": `import React from 'react'; export function Select({ariaLabel,disabled,options,onValueChange,value}) {return React.createElement('select', {'aria-label':ariaLabel,disabled,value,onChange:e=>onValueChange(e.target.value)},options.map(o=>React.createElement('option',{key:o.value,value:o.value},o.label)));}`,
  "./company-team-access": `export function useCompanyTeamSession(){return globalThis.__changeTeam;}`,
  "@/features/auth/session/auth-session-provider": `export function useAuthSession(){return globalThis.__changeAuth;}`,
};
before(async () => {
  dom = new JSDOM("<html><body><div id='root'></div></body></html>", {url:"http://localhost/my/team/change-requests"});
  for (const name of ["window","document","HTMLElement","HTMLInputElement","Event","MouseEvent"]) Object.defineProperty(globalThis,name,{configurable:true,value:name === "window" ? dom.window : name === "document" ? dom.window.document : dom.window[name]});
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vite = await createServer({root:rootDir,appType:"custom",logLevel:"silent",resolve:{alias:[...Object.keys(modules).map(source=>({find:source,replacement:`virtual:change:${source}`})),{find:"@",replacement:path.join(rootDir,"src")}]},server:{middlewareMode:true},plugins:[{name:"change-test",enforce:"pre",resolveId(source){return source.startsWith("virtual:change:") ? `\0${source}` : null;},load(id){return id.startsWith("\0virtual:change:") ? modules[id.slice("\0virtual:change:".length)] : null;}}]});
  ({FigmaTeam:Preview} = await vite.ssrLoadModule("/src/features/reference-preview/figma-team.tsx"));
  ({TeamMembersConnected:Members} = await vite.ssrLoadModule("/src/features/team-preview/team-members-preview.tsx"));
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
  globalThis.__changeTeam={paths:[],messages:[],accountId:42,companyId:77,accessToken:"token",refreshContext:async()=>{}};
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

test("대기 요청만 조회하지 못해도 변경 요청 목록과 최신 상태 확인을 남긴다", async () => {
  const ctx = setup(p => p.endsWith("/membership-change-requests") ? failure(500, "C999") : undefined);
  try {
    await render(ctx.root, Editor, { memberId: 2 });
    assert.match(document.body.textContent, /대기 요청 조회 실패/);
    assert.match(document.body.textContent, /구성원 변경 요청 목록/);
    assert.ok(button("최신 상태 다시 확인"));
  } finally { await ctx.dispose(); }
});

const photoPath = "/api/v1/me/profile-photo";
const photoSession = {
  uploadId: "eaef02a3-ea2f-4881-b004-ab797614015f",
  upload: { method: "PUT", url: "https://files.example.test/photo", headers: { "Content-Type": "image/png" }, expiresAt: "2026-12-13T10:00:00+09:00" },
};
const oldPhoto = "https://files.example.test/one.png";
const newPhoto = "https://files.example.test/two.png";
const photo = () => document.querySelector("section img")?.getAttribute("src");
const fileInput = () => document.querySelector('input[type="file"]');
const png = new File(["abc"], "mine.png", { type: "image/png" });

async function choosePhoto(file) {
  const input = fileInput();
  assert.ok(input);
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => { input.dispatchEvent(new window.Event("change", { bubbles: true })); });
}
async function waitForPhoto(check) {
  for (let i = 0; i < 100 && !check(); i++) await act(tick);
  assert.ok(check(), document.body.textContent);
}

test("팀원 상세에는 사진을 표시하고 다른 계정에는 교체 기능을 노출하지 않는다", async () => {
  const ctx = setup(p => p.endsWith("/members/2") ? success({ ...member(), profileImageUrl: oldPhoto }) : null);
  try {
    await render(ctx.root, Editor, { memberId: 2 });
    assert.equal(photo(), oldPhoto);
    assert.equal(fileInput(), null);
    assert.doesNotMatch(document.body.textContent, /사진 바꾸기/);
  } finally { await ctx.dispose(); }
});

test("본인 사진은 저장소와 확정 요청이 모두 성공한 뒤 교체하고 직급·권한 초안을 유지한다", async () => {
  const ctx = setup((p) => {
    if (p.endsWith("/members/2")) return success({ ...member(), accountId: 42, profileImageUrl: oldPhoto });
    if (p === photoPath + "/upload-sessions") return success(photoSession);
    if (p === "/photo") return new Response(null, { status: 200 });
    if (p === photoPath) return success({ profileImageUrl: newPhoto });
  });
  try {
    await render(ctx.root, Editor, { memberId: 2 });
    await position(9);
    await click(button("회사 관리"));
    assert.equal(button("회사 관리").getAttribute("aria-checked"), "false");
    assert.match(document.body.textContent, /사진 바꾸기/);
    await choosePhoto(png);
    await waitForPhoto(() => photo() === newPhoto);
    const writes = ctx.calls.filter(({ init }) => ["POST", "PUT"].includes(init.method));
    assert.deepEqual(writes.map(c => [c.init.method, c.pathname]), [
      ["POST", photoPath + "/upload-sessions"], ["PUT", "/photo"], ["PUT", photoPath],
    ]);
    assert.deepEqual(JSON.parse(writes[0].init.body), {
      contentType: "image/png", sizeBytes: 3, sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    });
    assert.equal(writes[1].init.credentials, "omit");
    assert.deepEqual(writes[1].init.headers, photoSession.upload.headers);
    assert.equal(writes[1].init.body, png);
    assert.deepEqual(JSON.parse(writes[2].init.body), { uploadId: photoSession.uploadId });
    assert.equal(document.querySelector('select[aria-label="직급"]').value, "9");
    assert.equal(button("회사 관리").getAttribute("aria-checked"), "false");
    assert.equal(ctx.calls.filter(c => c.pathname.endsWith("/members/2")).length, 1);
  } finally { await ctx.dispose(); }
});

test("뷰어 본인이 형식 오류, 저장소 실패, 확정 거절 후에도 원래 사진을 유지하고 같은 파일로 재시도한다", async () => {
  let uploads = 0;
  const ctx = setup(p => {
    if (p.endsWith("/members/2")) return success({ ...member(), accountId: 42, role: "VIEWER", permissions: ["VIEW"], profileImageUrl: oldPhoto,
      capabilities: { ...member().capabilities, canRequestPermissionChange: false, canRequestPositionChange: false, canRequestRemoval: false } });
    if (p === photoPath + "/upload-sessions") return success(photoSession);
    if (p === "/photo") return new Response(null, { status: ++uploads === 1 ? 403 : 200 });
    if (p === photoPath) return uploads === 2 ? failure(422, "ACCOUNT_PROFILE_PHOTO_UPLOAD_INVALID") : success({ profileImageUrl: newPhoto });
  });
  try {
    await render(ctx.root, Editor, { memberId: 2 });
    await choosePhoto(new File(["x"], "x.gif", { type: "image/gif" }));
    assert.match(document.body.textContent, /JPG 또는 PNG/);
    assert.equal(ctx.calls.some(c => c.init.method === "POST"), false);
    await choosePhoto(png);
    await waitForPhoto(() => document.body.textContent.includes("저장소에 올리지 못했어요"));
    assert.equal(ctx.calls.some(c => c.pathname === photoPath), false);
    assert.equal(photo(), oldPhoto);
    await choosePhoto(png);
    await waitForPhoto(() => document.body.textContent.includes("올린 사진을 확인하지 못했어요"));
    assert.equal(photo(), oldPhoto);
    await choosePhoto(png);
    await waitForPhoto(() => photo() === newPhoto);
  } finally { await ctx.dispose(); }
});

test("사진 전송 중에는 중복 요청을 차단하고 팀원 상세가 바뀌면 이전 업로드를 확정하지 않는다", async () => {
  const storage = Promise.withResolvers();
  const ctx = setup(p => {
    if (p.endsWith("/members/2")) return success({ ...member(), accountId: 42, profileImageUrl: oldPhoto });
    if (p.endsWith("/members/3")) return success({ ...member(), membershipId: 3, profileImageUrl: newPhoto });
    if (p === photoPath + "/upload-sessions") return success(photoSession);
    if (p === "/photo") return storage.promise;
  });
  try {
    await render(ctx.root, Editor, { memberId: 2 });
    await choosePhoto(png);
    await waitForPhoto(() => ctx.calls.some(c => c.pathname === "/photo"));
    assert.equal(fileInput().disabled, true);
    assert.equal(photo(), oldPhoto);
    await choosePhoto(png);
    await render(ctx.root, Editor, { memberId: 3 });
    await act(async () => { storage.resolve(new Response(null, { status: 200 })); await tick(); });
    assert.equal(ctx.calls.filter(c => c.pathname === photoPath + "/upload-sessions").length, 1);
    assert.equal(ctx.calls.some(c => c.pathname === photoPath), false);
    assert.equal(fileInput(), null);
    assert.equal(photo(), newPhoto);
  } finally { await ctx.dispose(); }
});

for (const photoFirst of [true, false]) {
  test(`팀원 재조회와 사진 확정이 겹쳐 ${photoFirst ? "사진" : "조회"} 응답이 먼저 와도 둘 다 반영한다`, async () => {
    const reload = Promise.withResolvers(), save = Promise.withResolvers();
    const before = { ...member(), accountId: 42, profileImageUrl: oldPhoto };
    const after = { ...before, positionId: 9, positionName: "과장", version: 8 };
    let reads = 0;
    const ctx = setup(p => {
      if (p.endsWith("/members/2")) {
        reads++;
        if (reads === 1) return success(before);
        if (reads === 2) return reload.promise;
        return success({ ...after, profileImageUrl: "https://files.example.test/refreshed.png" });
      }
      if (p === photoPath + "/upload-sessions") return success(photoSession);
      if (p === "/photo") return new Response(null, { status: 200 });
      if (p === photoPath) return save.promise;
      if (p.startsWith("/api/v1/company-memberships/2/")) return failure(409, "CM001");
    });
    const finishSave = async () => act(async () => { save.resolve(success({ profileImageUrl: newPhoto })); await tick(); });
    const finishReload = async () => act(async () => { reload.resolve(success(after)); await tick(); });
    try {
      await render(ctx.root, Editor, { memberId: 2 });
      await choosePhoto(png);
      await waitForPhoto(() => ctx.calls.some(c => c.pathname === photoPath));
      assert.doesNotMatch(document.body.textContent, /최신 상태 다시 확인|구성원 변경 요청 목록/);
      await position(9);
      await click(button("직급 저장"));
      assert.equal(reads, 2);
      assert.equal(fileInput().disabled, true);
      if (photoFirst) { await finishSave(); await finishReload(); }
      else { await finishReload(); await finishSave(); }
      assert.equal(photo(), newPhoto);
      assert.equal(document.querySelector('select[aria-label="직급"]').value, "9");
      assert.match(document.body.textContent, /구성원 변경 요청 목록/);
      await click(button("최신 상태 다시 확인"));
      assert.equal(photo(), "https://files.example.test/refreshed.png");
    } finally { await ctx.dispose(); }
  });
}

for (const [status, code, message] of [
  [401, "C004", "로그인한 뒤 다시 시도해 주세요."],
  [403, "AUTHENTICATION_ACCOUNT_NOT_ACTIVE", "현재 계정으로 사진을 바꿀 수 없어요."],
  [409, "AC003", "현재 계정으로 사진을 바꿀 수 없어요."],
  [413, "ACCOUNT_PROFILE_PHOTO_TOO_LARGE", "5MB 이하 파일만 올릴 수 있어요."],
  [415, "ACCOUNT_PROFILE_PHOTO_TYPE_NOT_ALLOWED", "JPG 또는 PNG 파일만 올릴 수 있어요."],
  [422, "ACCOUNT_PROFILE_PHOTO_UPLOAD_INVALID", "올린 사진을 확인하지 못했어요. 다시 올려 주세요."],
  [503, "COMPANY_DOCUMENT_STORAGE_UNAVAILABLE", "사진 저장소를 이용할 수 없어요. 잠시 뒤 다시 시도해 주세요."],
  [400, "C001", "사진 변경 결과를 확인하지 못했어요. 다시 시도해 주세요."],
]) {
  test(`사진 서버 오류 ${code}에 맞게 안내하고 기존 사진을 유지한다`, async () => {
    const ctx = setup(p => {
      if (p.endsWith("/members/2")) return success({ ...member(), accountId: 42, profileImageUrl: oldPhoto });
      if (p === photoPath + "/upload-sessions") return failure(status, code);
    });
    try {
      await render(ctx.root, Editor, { memberId: 2 });
      await choosePhoto(png);
      await waitForPhoto(() => !!document.querySelector('[role="alert"]'));
      assert.equal(document.querySelector('[role="alert"]').textContent, message);
      assert.equal(photo(), oldPhoto);
      assert.equal(fileInput().disabled, false);
      assert.equal(ctx.calls.filter(c => c.pathname === photoPath + "/upload-sessions").length, 1);
    } finally { await ctx.dispose(); }
  });
}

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

test("팀원 표에 대표 직급과 한국 날짜·시각을 표시하고 편집할 수 있는 팀원만 편집을 연다", async () => {
  const base = { ...member(), joinedAt: "2024-03-19T15:01:00Z", lastLoginAt: "2024-03-20T05:32:00Z" };
  const ctx = setup(path => path.endsWith("/members") && success({ content: [
    { ...base, accountId: 42, membershipId: 1, positionType: "REPRESENTATIVE", positionName: "대표자" },
    { ...base, lastLoginAt: null },
  ], totalPages: 1 }));
  try {
    await render(ctx.root, Members);
    const rows = document.querySelectorAll("tbody tr");
    assert.deepEqual([...rows[0].cells].slice(2).map(td => td.textContent), ["대표", "관리자", "2024.03.20", "2024.03.20 14:32", "보기"]);
    assert.equal(rows[1].cells[5].textContent, "-");
    assert.equal(rows[1].querySelector("a").textContent, "편집");
    assert.equal(rows[1].querySelector("a").getAttribute("href"), "/my/team/members/2");
  } finally { await ctx.dispose(); }
});

test("실제 생일·휴대폰과 로그인 정보를 표시한다", async () => {
  const ctx = setup(path => path.endsWith("/members/2") && success({
    ...member(), birthDate: "1994-09-28", mobilePhone: "01000000000", lastLoginAt: "2026-08-26T14:02:00Z", joinedAt: "2024-03-14T15:00:00Z",
  }));
  try {
    await render(ctx.root, Editor, { memberId: 2, fullPage: true });
    const text = document.body.textContent;
    assert.match(text, /target@example.test · Google 계정 연동됨/);
    assert.match(text, /마지막 로그인2026.08.26 오후 11:02/);
    assert.match(text, /가입일2024.03.15/);
    assert.match(text, /생년월일1994.09.28/);
    assert.match(text, /핸드폰번호010.0000.0000/);
  } finally { await ctx.dispose(); }
});

test("등록하지 않은 프로필은 빈 표시를 쓰고 본인 조회는 권한 저장을 노출하지 않는다", async () => {
  const ctx = setup(path => path.endsWith("/members/2") && success({
    ...member(), accountId: 42, birthDate: null, mobilePhone: null, lastLoginAt: null, capabilities: {},
  }));
  try {
    await render(ctx.root, Editor, { memberId: 2, fullPage: true });
    assert.doesNotMatch(document.body.textContent, /Google 계정 연동됨|권한 저장하기/);
    assert.match(document.body.textContent, /생년월일-핸드폰번호-/);
    assert.match(document.body.textContent, /2개의 권한이 있어요!/);
    assert.ok(document.querySelector("select").disabled);
    assert.equal(button("대리인").classList.contains("opacity-40"), false);
  } finally { await ctx.dispose(); }
});

test("수정할 수 없는 대표자에게는 권한 전체 선택과 변경 제한을 안내한다", async () => {
  const ctx = setup(path => path.endsWith("/members/2") && success({
    ...member(), positionId: 1, positionName: "대표자", positionType: "REPRESENTATIVE", capabilities: {},
  }));
  try {
    await render(ctx.root, Editor, { memberId: 2, fullPage: true });
    assert.match(document.body.textContent, /모두 선택했어요!/);
    assert.match(document.body.textContent, /대표자는 직급과 모든 권한을 변경할 수 없어요/);
    assert.doesNotMatch(document.body.textContent, /권한 저장하기/);
    // 바꿀 수 없는 역할은 시안처럼 흐리게 보이고, 지금 역할만 또렷하게 남는다.
    const dimmed = ["뷰어", "대리인", "관리자"].map(role => [button(role).disabled, button(role).classList.contains("opacity-40")]);
    assert.deepEqual(dimmed, [[true, true], [true, true], [true, false]]);
  } finally { await ctx.dispose(); }
});

test("권한 변경 동의 재시도에서 적용된 요청을 다시 받으면 상세와 처리 내역 링크를 유지한다", async () => {
  const attempts = [];
  const ctx = setup((path, init) => {
    if (path.endsWith("/members/2") && attempts.length === 2) {
      return success({ ...member(), version: 8, role: "VIEWER", permissions: ["VIEW"] });
    }
    if (path.endsWith("/2/change-requests") && init.method === "POST") {
      attempts.push(JSON.parse(init.body));
      if (attempts.length === 1) throw new TypeError("응답 유실");
      return success({ outcome: "REUSED", membership: null, request: {
        ...request(), kind: "PERMISSIONS", status: "APPLIED", proposedPermissionCodes: ["VIEW"], appliedMembershipVersion: 8,
      } });
    }
  });
  try {
    await render(ctx.root, Editor, { memberId: 2, fullPage: true });
    await click(button("뷰어"));
    await click(button("권한 저장"));
    await click(button("같은 요청 재시도"));
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[1], attempts[0]);
    assert.equal(document.querySelector('a[href="/my/team/change-requests/31"]').textContent, "요청 #31 처리 내역 확인");
    assert.match(document.querySelector("h1").textContent, /동의 대상님 뷰어/);
    assert.match(document.body.textContent, /기존 요청의 현재 처리 결과: 적용 완료/);
    assert.deepEqual(globalThis.__changeTeam.paths, []);
    assert.deepEqual(globalThis.__changeTeam.messages, []);
  } finally { await ctx.dispose(); }
});

for (const outcome of ["저장 성공", "동의 대기", "세션 오류", "재조회 오류", "재조회 불일치", "미저장 직급"]) {
  test(`권한 변경 후 목록 복귀 조건을 확인한다 · ${outcome}`, async () => {
    const waiting = outcome === "동의 대기";
    let saved = false;
    const ctx = setup((path, init) => {
      if (path.endsWith("/members/2")) {
        if (saved && outcome === "재조회 오류") return failure(500, "SERVER_ERROR");
        if (saved && outcome === "재조회 불일치") return success({ ...member(), version: 9 });
        return success({ ...member(), permissions: saved ? ["VIEW"] : member().permissions,
          capabilities: { ...member().capabilities, canChangePermissions: !waiting } });
      }
      if (path.endsWith("/permissions")) {
        saved = true;
        return success({ status: "ACTIVE", permissions: ["VIEW"] });
      }
      if (path.endsWith("/2/change-requests") && init.method === "POST") {
        return success({ outcome: "CREATED", request: { ...request(), kind: "PERMISSIONS" } });
      }
    });
    if (outcome === "세션 오류") globalThis.__changeTeam.refreshContext = async () => { throw Error("세션 갱신 오류"); };
    try {
      await render(ctx.root, Editor, { memberId: 2, fullPage: true });
      if (outcome === "미저장 직급") await position(9);
      await click(button("뷰어"));
      await click(button("권한 저장"));
      assert.equal(saved, !waiting);
      if (waiting) assert.match(document.body.textContent, /동의 요청을 보냈습니다/);
      if (outcome === "미저장 직급") {
        assert.equal(document.querySelector("select").value, "9");
        globalThis.__changeTeam.accessToken = "refreshed-token";
        await render(ctx.root, Editor, { memberId: 2, fullPage: true });
        assert.equal(document.querySelector("select").value, "9");
      }
      if (outcome === "재조회 불일치") {
        assert.equal(ctx.calls.filter(call => call.pathname.endsWith("/members/2")).length, 2);
        assert.equal(button("관리자").getAttribute("aria-pressed"), "true");
        assert.match(document.body.textContent, /다시 조회한 권한이 저장한 내용과 달라요/);
        assert.doesNotMatch(document.body.textContent, /변경이 적용되었습니다|성공적으로 변경했어요/);
      }
      if (outcome === "세션 오류") assert.match(document.body.textContent, /갱신에 실패/);
      assert.deepEqual(globalThis.__changeTeam.paths, outcome === "저장 성공" ? ["/my/team"] : []);
      assert.deepEqual(globalThis.__changeTeam.messages, outcome === "저장 성공" ? ["동의 대상님 권한을 성공적으로 변경했어요!"] : []);
    } finally { await ctx.dispose(); }
  });
}

for (const frameId of ["3137:54443", "3137:54779"]) {
  test(`권한 요약은 시안 최초 진입에만 예시 문구를 쓰고 조작과 재진입 뒤에는 선택한 수를 표시한다 · ${frameId}`, async () => {
    const ctx = setup();
    const team = () => document.querySelectorAll("button[aria-expanded][aria-controls]")[1];
    try {
      await render(ctx.root, Preview, { frameId });
      assert.match(team().textContent, /1개의 권한을 선택했어요!/);
      assert.equal(document.getElementById(team().getAttribute("aria-controls")).querySelectorAll("input:checked").length, 4);
      if (frameId === "3137:54443") {
        await click(team());
        assert.match(team().textContent, /4개의 권한을 선택했어요!/);
        await click(team());
      } else {
        await position("대리");
      }
      assert.match(team().textContent, /4개의 권한을 선택했어요!/);
      await click(button("목록으로 돌아가기"));
      await click(button("편집"));
      assert.match(team().textContent, /4개의 권한을 선택했어요!/);
      await click(document.querySelector('input[aria-label="팀원 초대"]'));
      assert.match(team().textContent, /3개의 권한을 선택했어요!/);
    } finally { await ctx.dispose(); }
  });
}

test("정적 팀원 미리보기에서 저장 전 선택을 확인하고 저장한 직급과 역할을 목록에 반영한다", async () => {
  const ctx = setup();
  try {
    await render(ctx.root, Preview, { frameId: "3137:54779" });
    const selected = [...document.querySelectorAll("input:checked")].map(el => el.getAttribute("aria-label"));
    assert.deepEqual(selected, ["회사 정보 조회", "팀원 목록 조회", "팀원 초대", "팀원정보 편집", "팀원 내보내기"]);
    assert.equal(button("권한 저장하기").disabled, false);
    await click(button("대리인"));
    await click(button("권한 저장하기"));
    assert.match(document.querySelector("tbody").textContent, /김인중.*대리인/);
    assert.match(document.body.textContent, /김인중님 권한을 성공적으로 변경했어요!/);
    await click(button("편집"));
    assert.equal(button("대리인").getAttribute("aria-pressed"), "true");
    const groups = [...document.querySelectorAll("button[aria-expanded][aria-controls]")];
    assert.equal(groups.length, 2);
    for (const [index, count] of [4, 1].entries()) {
      const group = groups[index];
      const items = document.getElementById(group.getAttribute("aria-controls"));
      assert.equal(items.querySelectorAll("input:checked").length, count);
      assert.ok(group.textContent.includes(`${count}개의 권한을 선택했어요!`));
    }
    assert.equal(button("권한 저장하기").disabled, true);
    assert.equal(ctx.calls.length, 0);
  } finally { await ctx.dispose(); }
});

test("본인 미리보기에서는 사진 선택과 목록 복귀만 가능하고 대표자 권한은 모두 잠긴다", async () => {
  const ctx = setup();
  try {
    await render(ctx.root, Preview, { frameId: "3137:54225" });
    assert.match(document.body.textContent, /사진 바꾸기/);
    assert.equal(document.querySelectorAll("input:checked").length, 2);
    assert.equal(document.body.textContent.match(/1개의 권한이 있어요!/g)?.length, 2);
    assert.ok(document.querySelector("input[type=file]"));
    assert.doesNotMatch(document.body.textContent, /권한 저장하기/);
    await click(button("목록으로 돌아가기"));
    await click(button("보기"));
    assert.equal(document.querySelector("input[type=file]"), null);
    assert.equal(document.querySelectorAll("input[type=checkbox]:checked:disabled").length, 15);
    assert.equal(ctx.calls.length, 0);
  } finally { await ctx.dispose(); }
});
