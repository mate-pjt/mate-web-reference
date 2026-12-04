import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
const source = readFileSync(new URL("./company-entry.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { companyEntryTarget } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

test("My-page entry survives company step links and preserves target query/hash", () => {
  assert.equal(companyEntryTarget("/auth/company/register/document?retry=1#upload", "http://preview.test/auth/company?entry=my"), "/auth/company/register/document?retry=1&entry=my#upload");
  assert.equal(companyEntryTarget("/preview/live/auth/company/find", "http://preview.test/preview/live/auth/company?entry=my"), "/preview/live/auth/company/find?entry=my");
});
test("signup, other destinations and external links do not inherit company-entry state", () => {
  assert.equal(companyEntryTarget("/auth/company/find", "http://preview.test/auth/company"), null);
  assert.equal(companyEntryTarget("/bids", "http://preview.test/auth/company?entry=my"), null);
  assert.equal(companyEntryTarget("https://external.test/auth/company", "http://preview.test/auth/company?entry=my"), null);
  assert.equal(companyEntryTarget("/auth/company?entry=my", "http://preview.test/auth/company?entry=my"), null);
});
