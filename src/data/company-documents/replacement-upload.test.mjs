import test from "node:test";
import assert from "node:assert/strict";
import { executeReplacementUpload, restartReplacementAttempt } from "./replacement-upload.ts";
const metadata={replacesVersionId:"v1",originalFilename:"document.pdf",contentType:"application/pdf",sizeBytes:3,sha256:"a".repeat(64)};
const session=(url="https://objects.test/fresh")=>({documentId:"d",versionId:"v2",versionNumber:2,status:"UPLOAD_READY",upload:{method:"PUT",url,headers:{},expiresAt:"2026-10-19T00:10:00Z"},sessionExpiresAt:"2026-10-19T00:30:00Z"});
const ok=data=>Response.json({isSuccess:true,data});
test("expired presign is renewed with identical metadata and key on retry",async t=>{
 const calls=[];let count=0;t.mock.method(globalThis,"fetch",async(url,init={})=>{calls.push({url:String(url),init});if(String(url).endsWith("/versions"))return ok(session(++count===1?"https://objects.test/expired":"https://objects.test/fresh"));if(String(url).includes("expired"))return new Response(null,{status:403});if(String(url).startsWith("https://objects"))return new Response(null,{status:200});return ok({status:"OCR_PENDING"});});
 const attempt={key:"same-key",metadata};await assert.rejects(executeReplacementUpload("test-token","d",new Blob(["pdf"]),attempt));await executeReplacementUpload("test-token","d",new Blob(["pdf"]),attempt);
 const creates=calls.filter(c=>c.url.endsWith("/versions"));assert.equal(creates.length,2);assert.deepEqual(creates.map(c=>new Headers(c.init.headers).get("Idempotency-Key")),["same-key","same-key"]);assert.deepEqual(JSON.parse(creates[1].init.body),metadata);assert.equal(new Headers(calls.find(c=>c.url.includes("objects.test/fresh")).init.headers).get("Authorization"),null);
});
test("session expiration during completion requires explicit reread before a new key",async t=>{
 const calls=[];t.mock.method(globalThis,"fetch",async(url,init={})=>{calls.push({url:String(url),init});if(String(url).endsWith("upload-completions"))return Response.json({isSuccess:false,code:"COMPANY_DOCUMENT_UPLOAD_SESSION_EXPIRED"},{status:409});if(String(url).endsWith("/versions"))return ok([{versionId:"v1",current:true},{versionId:"v2",current:false}]);return ok({versionId:"v2",status:"UPLOAD_READY",canRetry:false});});
 const attempt={key:"expired-key",metadata,session:session(),uploaded:true};await assert.rejects(executeReplacementUpload("test-token","d",new Blob(["pdf"]),attempt));assert.equal(attempt.expired,true);
 const fresh=await restartReplacementAttempt("test-token","d",attempt);assert.notEqual(fresh.key,attempt.key);assert.equal(fresh.metadata.replacesVersionId,"v1");assert.equal(fresh.uploaded,undefined);assert.equal(calls.filter(c=>c.init.method==="POST").length,1);
});
test("restart refuses a changed current version or a candidate already processing",async t=>{
 let changed=true;t.mock.method(globalThis,"fetch",async url=>String(url).endsWith("/versions")?ok([{versionId:changed?"v3":"v1",current:true}]):ok({versionId:"v2",status:"OCR_PROCESSING",canRetry:false}));
 const attempt={key:"k",metadata,session:session(),expired:true};await assert.rejects(restartReplacementAttempt("test-token","d",attempt),/현재 서류/);changed=false;await assert.rejects(restartReplacementAttempt("test-token","d",attempt),/처리 중/);
});
