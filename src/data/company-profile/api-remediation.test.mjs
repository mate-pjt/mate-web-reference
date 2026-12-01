import test from "node:test";
import assert from "node:assert/strict";
import { getCompanyProfileChangeProposals, decideCompanyProfileProposal, CompanyProfileApiError, getCompanyConstructionCapabilities, updateCompanyCapability, deleteCompanyCapability, getCompanyPublicProcurementPerformances } from "./client.ts";
import { saveRegistrationManualProfile } from "./registration-manual-profile.ts";
import { getCurrentAccountBusinessConnection } from "../company-onboarding/client.ts";
import { enrichmentMessage } from "./enrichment.ts";
const ok = data => Response.json({isSuccess:true,data});
test("all proposal pages use size 2, including pages after the first", async t => {
 const calls=[]; t.mock.method(globalThis,"fetch",async url=>{ const q=new URL(url).searchParams;calls.push(q); const page=Number(q.get("page")); return ok({items:[{proposalId:`p${page}`,items:[]}],page,size:2,totalPages:3,totalElements:5}); });
 const result=await getCompanyProfileChangeProposals("test-token",42);
 assert.deepEqual(result.items.map(x=>x.proposalId),["p0","p1","p2"]); assert.ok(calls.every(q=>q.get("size")==="2"));
});
test("409 preserves newest proposal and typed conflict reason",async t=>{
 const data={proposal:{proposalId:"p1",version:3,items:[]},conflictReason:"VERSION_CONFLICT"};
 t.mock.method(globalThis,"fetch",async()=>Response.json({isSuccess:false,code:"CONFLICT",data},{status:409}));
 await assert.rejects(decideCompanyProfileProposal("test-token",42,"p1",[{itemId:"i",expectedVersion:1,decision:"ACCEPT"}]),error=>error instanceof CompanyProfileApiError && error.status===409 && error.data.proposal.version===3);
});
test("number registration creates first capability from real empty result and server industry ID, then retries without duplication",async t=>{
 let created=false;const writes=[];
 t.mock.method(globalThis,"fetch",async(url,init={})=>{
  const path=new URL(url).pathname, method=init.method??"GET";
  if(path.endsWith("/account-business-connections/current"))return new Response('{"isSuccess":true,"data":{"primaryIndustry":{"industryId":8,"code":"4991","name":"지붕판금"},"companyProfile":{"capability":{"amountKrw":99999999999999999999}}}}');
  if(path.endsWith("construction-capability-assessments")&&method==="GET")return created?new Response('{"isSuccess":true,"data":{"representativeAssessmentId":"a","industries":[{"industryId":8,"industryCode":"4991","industryName":"지붕판금","assessments":[{"assessmentId":"a","amountKrw":99999999999999999999,"assessmentYear":null,"representativeLicense":null,"version":1}]}]}}'):ok({representativeAssessmentId:null,industries:[]});
  if(path.endsWith("construction-capability-assessments")&&method==="POST"){created=true;writes.push(JSON.parse(init.body));return ok({assessmentId:"a",version:1});}
  if(path.endsWith("public-certifications"))return ok({items:[]});
  throw new Error(`unexpected ${method} ${path}`);
 });
 const connection=await getCurrentAccountBusinessConnection("test-token");
 const draft={amountKrw:String(connection.companyProfile.capability.amountKrw),assessmentYear:null,representativeLicense:null,primaryIndustryCode:connection.primaryIndustry.code,resolvedIndustry:connection.primaryIndustry,certifications:{}};
 await saveRegistrationManualProfile("test-token",42,draft);await saveRegistrationManualProfile("test-token",42,draft);
 assert.deepEqual(writes,[{amountKrw:"99999999999999999999",assessmentYear:null,representativeLicense:null,industryId:8,assessmentSubjectName:"지붕판금"}]);
});
test("existing amount roundtrip preserves twenty digits and delete accepts empty 204",async t=>{
 const writes=[]; t.mock.method(globalThis,"fetch",async(url,init={})=>{if(init.method==="DELETE")return new Response(null,{status:204});if(init.method==="PATCH"){writes.push(JSON.parse(init.body));return ok({});}return new Response('{"isSuccess":true,"data":{"industries":[{"assessments":[{"amountKrw":99999999999999999999}]}]}}');});
 const value=(await getCompanyConstructionCapabilities("test-token",42)).industries[0].assessments[0].amountKrw;
 await updateCompanyCapability("test-token",42,"a",{amountKrw:String(value),assessmentYear:null,representativeLicense:false},9);
 await deleteCompanyCapability("test-token",42,"a");assert.equal(writes[0].amountKrw,"99999999999999999999");assert.equal(writes[0].expectedVersion,9);
});
test("procurement request uses fromYear/toYear and preserves exact DTO amount",async t=>{
 t.mock.method(globalThis,"fetch",async url=>{const q=new URL(url).searchParams;assert.equal(q.get("fromYear"),"2020");assert.equal(q.get("toYear"),"2025");return new Response('{"isSuccess":true,"data":{"fromYear":2020,"toYear":2025,"items":[{"basisYear":2025,"periodType":"YEAR","periodStart":"2025-01-01","periodEnd":"2025-12-31","constructionContractCount":12,"constructionContractAmountKrw":99999999999999999999,"linkSystemName":"기관","observedAt":"2026-01-01T00:00:00Z"}]}}');});
 const result=await getCompanyPublicProcurementPerformances("test-token",42,2020,2025);assert.equal(result.items[0].constructionContractAmountKrw,"99999999999999999999");
});
test("completed enrichment distinguishes no data and failed sources",()=>{
 const run={status:"COMPLETED",steps:[{status:"SUCCESS"},{status:"NO_DATA"},{status:"PERMANENT_FAILURE"}]};assert.match(enrichmentMessage(run),/확인하지 못했/);assert.match(enrichmentMessage({...run,steps:[{status:"NO_DATA"}]}),/자료가 없/);assert.match(enrichmentMessage({...run,steps:[]}),/확인하지 못/);
});
