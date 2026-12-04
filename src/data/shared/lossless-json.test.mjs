import test from "node:test";
import assert from "node:assert/strict";
import { parseLosslessJson, readLosslessJson } from "./lossless-json.ts";
import { moneyLabel, amountInputLabel } from "../company-profile/money.ts";
test("raw 20-digit JSON amount survives parsing, input string, display and JSON write", async () => {
 const body = await readLosslessJson(new Response('{"data":{"amountKrw":99999999999999999999,"version":4,"id":123}}'));
 assert.equal(body.data.amountKrw, "99999999999999999999");
 assert.equal(body.data.version, 4); assert.equal(body.data.id, 123);
 assert.equal(moneyLabel(body.data.amountKrw), "99,999,999,999,999,999,999원");
 assert.match(amountInputLabel(body.data.amountKrw), /999/);
 assert.equal(JSON.stringify({amountKrw: String(body.data.amountKrw)}), '{"amountKrw":"99999999999999999999"}');
});
test("token scanning keeps escaped quoted text and safe numeric values unchanged", () => {
 const input = String.raw`{"text":"amount 99999999999999999999 \"quote\"","nested":[9007199254740991,-9007199254740993,1.5,null,true],"exp":1e20}`;
 const result = parseLosslessJson(input);
 assert.equal(result.text, 'amount 99999999999999999999 "quote"');
 assert.deepEqual(result.nested, [9007199254740991,"-9007199254740993",1.5,null,true]);
 assert.equal(result.exp,"100000000000000000000");
});
test("malformed JSON is rejected, and unsafe pre-parsed numbers are never shown as exact money", () => {
 for (const input of ['{"n":00}', '[99999999999999999999,]', '{"s":"unterminated}', 'undefined']) assert.throws(()=>parseLosslessJson(input), SyntaxError);
 assert.equal(moneyLabel(1e20), "금액 확인 필요");
});
test("company editor's compact amount hint keeps all digits and the default display unchanged", () => {
 assert.equal(amountInputLabel("120000000"), "1억 2,000만 원");
 assert.equal(amountInputLabel("120000000", { compactMan: true }), "1억 2천만 원");
 assert.equal(amountInputLabel("120010007", { compactMan: true }), "1억 2,001만 7 원");
 assert.equal(amountInputLabel("99999999999999999999", { compactMan: true }), "999,999,999,999억 9,999만 9,999 원");
 assert.equal(amountInputLabel("0", { compactMan: true }), "0원");
 assert.equal(amountInputLabel(1e20, { compactMan: true }), "정확한 금액을 확인해 주세요");
});
