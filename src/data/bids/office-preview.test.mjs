import assert from "node:assert/strict";
import test from "node:test";
import { deflateRawSync } from "node:zlib";
import { JSDOM } from "jsdom";
import { OFFICE_PREVIEW_LIMITS, readOfficePreview } from "./office-preview.ts";
const dom = new JSDOM("");
globalThis.DOMParser = dom.window.DOMParser;

function zip(files, options = {}) {
  const locals = [], central = []; let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const plain = Buffer.from(content), bytes = options.deflate ? deflateRawSync(plain) : plain, filename = Buffer.from(name);
    const local = Buffer.alloc(30), entry = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(options.encrypted ? 1 : 0, 6); local.writeUInt16LE(options.deflate ? 8 : 0, 8); local.writeUInt32LE(bytes.length, 18); local.writeUInt32LE(options.size ?? plain.length, 22); local.writeUInt16LE(filename.length, 26);
    entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(options.encrypted ? 1 : 0, 8); entry.writeUInt16LE(options.deflate ? 8 : 0, 10); entry.writeUInt32LE(bytes.length, 20); entry.writeUInt32LE(options.size ?? plain.length, 24); entry.writeUInt16LE(filename.length, 28); entry.writeUInt32LE(offset, 42);
    locals.push(local, filename, bytes); central.push(entry, filename); offset += local.length + filename.length + bytes.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(options.count ?? Object.keys(files).length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, directory, end]));
}
test("HWPX extracts compressed text without executing encoded markup", async () => {
  const result = await readOfficePreview(zip({ "Contents/section0.xml": '<s xmlns:p="urn:p"><p:p><p:t>&lt;script&gt;alert(1)&lt;/script&gt;</p:t></p:p></s>' }, { deflate: true }), "HWPX");
  assert.equal(result.kind, "text"); assert.deepEqual(result.paragraphs, ["<script>alert(1)</script>"]);
});
test("XLSX reads cached values, keeps empty cells, and ignores external relationships and formulas", async () => {
  const files = {
    "xl/workbook.xml": '<w xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheet name="입찰" r:id="1"/><sheet name="외부" r:id="2"/></w>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="1" Target="worksheets/sheet1.xml"/><Relationship Id="2" Target="https://example.invalid/secret" TargetMode="External"/></Relationships>',
    "xl/sharedStrings.xml": '<sst><si><t>품목명</t></si></sst>',
    "xl/worksheets/sheet1.xml": '<sheet><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1"><f>WEBSERVICE("https://example.invalid")</f><v>42</v></c><c r="D1"><f>1+2</f></c></row></sheet>',
  };
  const oldFetch = globalThis.fetch; globalThis.fetch = () => { throw new Error("External fetch must never happen"); };
  try {
    const result = await readOfficePreview(zip(files), "SPREADSHEET");
    assert.equal(result.sheets.length, 1); assert.deepEqual(result.sheets[0].rows[0], ["품목명", "", "42", "수식 결과 미제공"]);
  } finally { globalThis.fetch = oldFetch; }
});
test("preview rejects encrypted files, DTD, traversal, malformed ZIP and oversized inputs", async () => {
  await assert.rejects(readOfficePreview(zip({ "Contents/section0.xml": "x" }, { encrypted: true }), "HWPX"), /암호/);
  await assert.rejects(readOfficePreview(zip({ "Contents/section0.xml": '<!DOCTYPE s [<!ENTITY x SYSTEM "file:///etc/passwd">]><s>&x;</s>' }), "HWPX"), /외부 엔터티/);
  await assert.rejects(readOfficePreview(zip({ "../evil.xml": "x" }), "HWPX"), /압축 경로/);
  await assert.rejects(readOfficePreview(new Uint8Array([1, 2, 3]), "HWPX"), /지원하지 않는/);
  await assert.rejects(readOfficePreview(new Uint8Array(OFFICE_PREVIEW_LIMITS.fileBytes + 1), "HWPX"), /16MB/);
  await assert.rejects(readOfficePreview(zip({}, { count: 257 }), "HWPX"), /항목이 너무 많/);
});
test("declared and actual decompressed sizes are both bounded", async () => {
  await assert.rejects(readOfficePreview(zip({ "Contents/section0.xml": "x" }, { size: OFFICE_PREVIEW_LIMITS.entryBytes + 1 }), "HWPX"), /항목이 너무 커/);
  await assert.rejects(readOfficePreview(zip({ "Contents/section0.xml": "x".repeat(OFFICE_PREVIEW_LIMITS.entryBytes + 1) }, { deflate: true, size: 1 }), "HWPX"), /압축 해제 크기/);
});

test("XLSX keeps sparse source row numbers and announces omitted sheets", async () => {
  const files = {
    "xl/workbook.xml": '<w xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' + Array.from({ length: 21 }, (_, i) => `<sheet name="시트${i}" r:id="1"/>`).join("") + '</w>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="1" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": '<sheet><row r="10"><c r="C10"><v>10</v></c></row><row r="100"><c r="A100"><v>100</v></c></row></sheet>',
  };
  const result = await readOfficePreview(zip(files), "SPREADSHEET");
  assert.equal(result.sheets.length, 20); assert.equal(result.truncated, true);
  assert.deepEqual(result.sheets[0].rowNumbers, [10, 100]);
  assert.deepEqual(result.sheets[0].rows, [["", "", "10"], ["100"]]);
});
