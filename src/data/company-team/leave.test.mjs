import test from "node:test";
import assert from "node:assert/strict";
import { leaveMyCompanyMembership } from "./client.ts";
test("own leave posts expectedVersion to its distinct endpoint",async t=>{
 t.mock.method(globalThis,"fetch",async(url,init)=>{assert.equal(new URL(url).pathname,"/api/v1/company-memberships/12/leave");assert.equal(init.method,"POST");assert.deepEqual(JSON.parse(init.body),{expectedVersion:7});return Response.json({isSuccess:true,data:{membershipId:12,status:"LEFT",version:8}});});
 assert.equal((await leaveMyCompanyMembership("test-token",12,7)).status,"LEFT");
});
