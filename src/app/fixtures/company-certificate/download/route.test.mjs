import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("./route.preview.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { GET } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

test("fixture download returns an attachment with the complete original PDF bytes", async () => {
  const response = await GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.equal(response.headers.get("content-disposition"), 'attachment; filename="company-certificate.pdf"');
  assert.equal(response.headers.get("cache-control"), "no-store");
  const original = await readFile("src/data/reference-preview/files/company-certificate.pdf");
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), original);
  assert.equal(original.subarray(0, 5).toString(), "%PDF-");
});
