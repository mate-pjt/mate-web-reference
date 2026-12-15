import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let vite, cacheDir, createBidsFixtureHandler, createBidsFixtureData, mapper, detailMapper;
before(async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
  cacheDir = await mkdtemp(path.join(tmpdir(), "mate-bids-fixture-"));
  vite = await createServer({ root, cacheDir, appType: "custom", logLevel: "silent", resolve: { alias: { "@": path.join(root, "src") } }, server: { middlewareMode: true } });
  ({ createBidsFixtureHandler, createBidsFixtureData } = await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/bids.ts"));
  mapper = await vite.ssrLoadModule("/src/data/bids/api-mapper.ts");
  detailMapper = await vite.ssrLoadModule("/src/data/bids/detail-api-mapper.ts");
});
after(async () => { await vite?.close(); if (cacheDir) await rm(cacheDir, { recursive: true, force: true }); });
async function request(handler, method, pathname, body) {
  const response = await handler(new URL(pathname, "https://fixture.invalid"), { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return response ? { status: response.status, ...await response.json() } : null;
}
const filters = "/api/v1/bid-notice-filters/current";

test("일반 목록 미리보기도 게시일 최신순으로 정렬한 뒤 페이지를 나눈다", async () => {
  const handler = createBidsFixtureHandler("corrected");
  const all = (await request(handler, "GET", "/api/v1/bid-notices?view=ALL&size=100")).data.items;
  const dates = all.map(row => row.noticePublishedAt);
  assert.ok(new Set(dates).size > 1);
  assert.deepEqual(dates, [...dates].sort().reverse());
  const first = (await request(handler, "GET", "/api/v1/bid-notices?view=ALL&size=2")).data.items;
  assert.deepEqual(first, all.slice(0, 2));
});

test("RESULT fixture filters first-place company and final award amount without replacing final award fields", async () => {
  const handler = createBidsFixtureHandler("figma");
  const base = "/api/v1/bid-notices?view=RESULT&keyword=%ED%8C%8C%EC%9D%B8%EC%97%A0&successfulBidAmountMin=1010072092000&successfulBidAmountMax=1010072092000";
  const response = await request(handler, "GET", base);
  assert.equal(response.data.totalElements, 2719);
  const first = mapper.mapPublicBidListResponse(response.data, "RESULT").items[0].resultSummary;
  assert.deepEqual(first.openingFirstPlace, { companyName: "(주)파인엠이에스", bidRate: 87.745 });
  assert.equal(first.successfulBidAmount, 1010072092000);
  assert.equal((await request(handler, "GET", `${base}&successfulBidAmountMin=1010072092001`.replace("successfulBidAmountMin=1010072092000&", ""))).data.totalElements, 0);
});

test("detail-source scenario preserves source values through the API mapper without altering generic fixtures", async () => {
  const handler = createBidsFixtureHandler("detail-source-inactive");
  for (const [id, type] of [[1, "CONSTRUCTION"], [3, "SERVICE"], [4, "GOODS"]]) {
    const response = await request(handler, "GET", `/api/v1/bid-notices/${id}`);
    const detail = detailMapper.mapPublicBidDetailResponse(response.data);
    assert.equal(detail.header.bidType, type);
    assert.equal(detail.sourceKey.bidNtceNo, "R25BK01252718");
    assert.equal(detail.schedule.bidCloseAt, "2026-06-01T10:00:00+09:00");
    assert.equal(detail.amount.basePrice, 1_000_000_000);
    assert.equal(detail.amount.pureConstructionCost, null);
    assert.equal(detail.procedure.successfulBidMethod, "소액수의견적");
    assert.equal(detail.procedure.successfulBidMethodStandard, "(2인 이상 견적 제출)");
    assert.equal(detail.eligibility.participationRegionDisplayName, "부산광역시");
    assert.deepEqual(createBidsFixtureData("detail-source-inactive", id).detailProps.detail, detail);
  }
  assert.equal(createBidsFixtureData("inactive", 1).detailProps.detail.schedule.bidCloseAt, "2026-10-23T10:00:00+09:00");
  const purchase = (await request(handler, "GET", "/api/v1/bid-notices/4/purchase-items")).data;
  assert.equal(purchase.summary.totalAmount, 108266400);
  assert.equal(purchase.summary.itemCount, purchase.items.length);
  assert.equal(purchase.summary.totalQuantity, 2);
  assert.equal(purchase.items[0].quantity * purchase.items[0].unitPrice, purchase.summary.totalAmount);
  assert.equal(purchase.items[0].specification, "규격서 참조");
});

test("purchase fixture status agrees with the returned rows and section totals", async()=>{
  for(const [id,scenario,status,count] of [[3,"service","NO_ROWS",0],[4,"goods","HAS_ROWS",1]]){
    const response=await request(createBidsFixtureHandler(scenario),"GET",`/api/v1/bid-notices/${id}/purchase-items`);
    assert.equal(response.status,200);assert.equal(response.data.status,status);
    assert.equal(response.data.items.length,count);assert.equal(response.data.summary.itemCount,count);assert.equal(response.data.totalElements,count);
  }
});

test("source attachments use the real DTO mapper and expose errors without inventing empty success", async () => {
  const handler = createBidsFixtureHandler("detail-source-inactive");
  for (const id of [1, 3, 4]) {
    const response = await request(handler, "GET", `/api/v1/bid-notices/${id}/attachments`);
    const files = detailMapper.mapBidAttachmentListResponse(response.data);
    assert.equal(files.bidNoticeId, id);
    assert.deepEqual(files.attachments.map(file => [file.attachmentId, file.fileOrder, file.previewType]), [[1, 1, "HWPX"], [2, 2, "HWPX"], [3, 3, "HWPX"]]);
    assert.ok(files.attachments.every(file => file.fileName === "공고문[국지도28호선 미로~하장 도로건설공사 2차분 관급자재(순환골재)].hwpx"));
  }
  const error = await request(createBidsFixtureHandler("detail-source-attachment-list-error"), "GET", "/api/v1/bid-notices/1/attachments");
  assert.equal(error.status, 503); assert.equal(error.isSuccess, false);
  const generic = await request(createBidsFixtureHandler("inactive"), "GET", "/api/v1/bid-notices/1/attachments");
  assert.deepEqual(detailMapper.mapBidAttachmentListResponse(generic.data).attachments, []);
});

test("fixture list uses the real mapper, zero-based pages, filters and supported initial component props", async () => {
  const handler = createBidsFixtureHandler("result");
  const page = await request(handler, "GET", "/api/v1/bid-notices?view=RESULT&page=1&size=10");
  const mapped = mapper.mapPublicBidListResponse(page.data, "RESULT");
  assert.equal(mapped.page, 2); assert.equal(mapped.items.length, 10); assert.equal(mapped.totalCount, 36);
  assert.equal(mapped.items[0].bidType, "CONSTRUCTION");
  const searched = await request(handler, "GET", "/api/v1/bid-notices?keyword=학교&bidTypes=GOODS");
  assert.equal(searched.data.totalElements, 9);
  assert.ok(searched.data.items.every(row => row.bidType === "GOODS"));
  assert.equal(createBidsFixtureData("goods").detailProps.detail.header.bidType, "GOODS");
  assert.equal(createBidsFixtureData("default", 2).detailProps.detail.id, 2);
  assert.equal(createBidsFixtureData("empty").listProps.initialResult.totalCount, 0);
  assert.equal(await request(handler, "POST", "/api/v1/bid-notices"), null);
});

test("figma scenario uses the visible source rows and dates without changing generic live-policy fixtures", async () => {
  const handler = createBidsFixtureHandler("figma");
  const response = await request(handler, "GET", "/api/v1/bid-notices?view=ALL&bidTypes=CONSTRUCTION&page=0&size=10");
  const page = mapper.mapPublicBidListResponse(response.data, "ALL");
  assert.equal(page.totalCount, 2719); assert.equal(page.totalPages, 272);
  assert.equal(page.items[0].noticeNumber, "R25BK01252718");
  assert.equal(page.items[0].noticeName, "대전보건대학교 혁신지원사업 학과 환경개선공사(시스템에어컨설치공사)");
  assert.equal(page.items[0].noticeAgencyName, "대전보건대학교");
  assert.equal(page.items[0].representativeIndustry.name, "지반조성ㆍ포장공사업");
  assert.equal(page.items[0].bidCloseAt, "2026-05-31T11:00:00+09:00");
  assert.equal(page.items[0].noticePublishedAt, "2026-05-20T09:00:00+09:00");
  assert.equal(page.items[0].estimatedPrice, 1010072092000);
  assert.deepEqual(page.items.slice(0, 3).map(row => row.contractMethod), ["PRIVATE", "GENERAL", "LIMITED"]);
  assert.deepEqual(createBidsFixtureData("figma").listProps.initialQuery.bidTypes, ["CONSTRUCTION"]);
  assert.match(createBidsFixtureData("figma").listFixtureHref, /bidTypes=CONSTRUCTION/);
  assert.deepEqual((await request(handler, "GET", filters)).data.filter.bidTypes, ["CONSTRUCTION"]);
  const detail = await request(handler, "GET", `/api/v1/bid-notices/${page.items[0].id}`);
  assert.equal(detail.data.id, page.items[0].id); assert.equal(detail.data.header.noticeName, page.items[0].noticeName);
  assert.doesNotThrow(() => detailMapper.mapPublicBidDetailResponse(detail.data));
  assert.equal(createBidsFixtureData("default").listProps.initialResult.totalCount, 36);
});

test("the same fixture supports switching ALL to RESULT and back through production mapping", async () => {
  for (const scenario of ["figma", "default"]) {
    const handler = createBidsFixtureHandler(scenario);
    for (const view of ["ALL", "RESULT", "CLOSING_SOON", "ALL"]) {
      const response = await request(handler, "GET", `/api/v1/bid-notices?view=${view}&page=0&size=10`);
      const mapped = mapper.mapPublicBidListResponse(response.data, view);
      assert.equal(mapped.items.length, 10);
      assert.equal(mapped.items[0].progressState, view === "RESULT" ? "RESULT_AVAILABLE" : "OPEN");
      assert.equal(mapped.items[0].resultSummary === null, view !== "RESULT");
      if (scenario === "figma" && view === "RESULT") {
        assert.equal(mapped.items[0].resultSummary.winnerName, "(주)파인엠이에스");
        assert.equal(mapped.items[0].resultSummary.successfulBidRate, 87.745);
      }
    }
  }
});

test("fixture detail sections pass every production DTO mapper", async () => {
  const handler = createBidsFixtureHandler("result-goods");
  for (const [suffix, name] of [
    ["", "mapPublicBidDetailResponse"], ["/base-amounts", "mapBidBaseAmountSectionResponse"],
    ["/purchase-items", "mapBidPurchaseItemSectionResponse"], ["/attachments", "mapBidAttachmentListResponse"],
    ["/construction-capability-limits", "mapBidConstructionCapabilityResponse"],
    ["/bid-results", "mapBidResultSectionResponse"], ["/related-notices", "mapRelatedBidNoticeResponse"],
  ]) {
    const result = await request(handler, "GET", `/api/v1/bid-notices/4${suffix}`);
    assert.doesNotThrow(() => detailMapper[name](result.data), name);
  }
  assert.equal((await request(handler, "GET", "/api/v1/bid-notices/999")).status, 404);
  assert.equal(await request(handler, "GET", "/api/v1/bid-notices/4/revisions"), null);
  assert.equal(await request(handler, "GET", "/api/v1/bid-notices/4/attachments/1/content"), null);
});

test("personal filter fixture handles actual version conflicts and validates values before memory changes", async () => {
  const handler = createBidsFixtureHandler("default");
  const initial = await request(handler, "GET", filters);
  mapper.mapPersonalBidNoticeFilterResponse(initial.data);
  const imported = await request(handler, "POST", `${filters}/import-company`, { expectedVersion: null });
  assert.equal(imported.data.version, 1); assert.deepEqual(imported.data.filter.industryCodes, ["4991"]);
  const conflict = await request(handler, "PUT", filters, { expectedVersion: null, filter: initial.data.filter });
  assert.equal(conflict.status, 409); assert.equal(conflict.code, "C007");
  const invalid = await request(handler, "PUT", filters, { expectedVersion: 1, filter: { ...initial.data.filter, amountType: "BASE_PRICE", amountMin: 2, amountMax: 1 } });
  assert.equal(invalid.status, 400);
  assert.equal((await request(handler, "GET", filters)).data.version, 1);
  assert.equal((await request(handler, "POST", `${filters}/reset`, { expectedVersion: 1 })).data.version, 2);
  assert.equal((await request(createBidsFixtureHandler("unregistered", () => false), "POST", `${filters}/import-company`, { expectedVersion: null })).code, "CO001");
  assert.equal((await request(createBidsFixtureHandler("unverified"), "POST", `${filters}/import-company`, { expectedVersion: null })).data.canImportCompany, true);
});

test("alert changes remain isolated in memory and counts follow the actual category contract", async () => {
  const handler = createBidsFixtureHandler("default");
  const endpoint = "/api/v1/me/bid-notice-alerts";
  const initial = await request(handler, "GET", `${endpoint}?category=GENERAL&page=0&size=20`);
  assert.equal(initial.data.counts.total, 6); assert.equal(initial.data.content.length, 3);
  assert.equal((await request(handler, "DELETE", `${endpoint}/1`)).data.active, false);
  assert.equal((await request(handler, "GET", `${endpoint}?category=GENERAL`)).data.counts.total, 5);
  assert.equal((await request(handler, "PUT", `${endpoint}/1`)).data.active, true);
  assert.equal((await request(createBidsFixtureHandler("inactive"), "GET", `${endpoint}/1`)).data.active, false);
  const failing = createBidsFixtureHandler("mutation-error");
  assert.equal((await request(failing, "DELETE", `${endpoint}/1`)).status, 503);
  assert.equal((await request(failing, "GET", `${endpoint}/1`)).data.active, true);
});

test("bid-alert Figma scenario supplies six real-contract cards and detail data", async () => {
  const handler = createBidsFixtureHandler("bid-alerts-default");
  const page = await request(handler, "GET", "/api/v1/me/bid-notice-alerts?category=GENERAL&page=0&size=20");
  assert.equal(page.data.counts.total, 6);
  assert.equal(page.data.counts.general, 6);
  assert.equal(page.data.counts.cancelled, 0);
  assert.equal(page.data.content.length, 6);
  const row = page.data.content[0];
  const detail = (await request(handler, "GET", `/api/v1/bid-notices/${row.bidNoticeId}`)).data;
  assert.doesNotThrow(() => detailMapper.mapPublicBidDetailResponse(detail));
  assert.equal(detail.header.noticeName, row.noticeName);
  assert.equal(detail.sourceKey.bidNtceNo, "R26BK01532990");
  assert.equal(detail.amount.estimatedPrice, 28250000);
  assert.equal(detail.agencies.demandAgency.name, "경상남도 함양군");
  assert.equal(detail.schedule.bidCloseAt, "2026-05-26T10:00:00+09:00");
});

test("bid-alert faults preserve failed rows and pages until the retry succeeds", async () => {
  const endpoint = "/api/v1/me/bid-notice-alerts";
  const partial = createBidsFixtureHandler("bid-alerts-partial-error");
  assert.equal((await request(partial, "DELETE", `${endpoint}/1`)).status, 503);
  assert.equal((await request(partial, "DELETE", `${endpoint}/2`)).data.active, false);
  const remaining = (await request(partial, "GET", `${endpoint}?category=GENERAL`)).data;
  assert.equal(remaining.counts.total, 5);
  assert.ok(remaining.content.some(row => row.bidNoticeId === 1));
  assert.equal((await request(partial, "DELETE", `${endpoint}/1`)).data.active, false);
  const pages = createBidsFixtureHandler("bid-alerts-page-error");
  assert.equal((await request(pages, "GET", `${endpoint}?category=GENERAL&page=0&size=20`)).data.content.length, 20);
  assert.equal((await request(pages, "GET", `${endpoint}?category=GENERAL&page=1&size=20`)).status, 503);
  assert.equal((await request(pages, "GET", `${endpoint}?category=GENERAL&page=1&size=20`)).data.content.length, 4);
});

test("bulk alert release fixture follows the backend contract and keeps rows when the first request fails", async () => {
  const endpoint = "/api/v1/me/bid-notice-alert-releases";
  const handler = createBidsFixtureHandler("bid-alerts-default");
  const selected = await request(handler, "POST", endpoint, { scope: "SELECTED", bidNoticeIds: [1, 2, 99] });
  assert.equal(selected.data.releasedCount, 2); assert.equal(selected.data.counts.total, 4);
  assert.equal((await request(handler, "POST", endpoint, { scope: "SELECTED", bidNoticeIds: Array.from({ length: 1001 }, (_, i) => i + 1) })).status, 400);
  assert.equal((await request(handler, "POST", endpoint, { scope: "ALL", bidNoticeIds: [1] })).status, 400);
  const all = await request(handler, "POST", endpoint, { scope: "ALL" });
  assert.equal(all.data.releasedCount, 4); assert.equal(all.data.counts.total, 0);
  const failing = createBidsFixtureHandler("bid-alerts-release-error");
  assert.equal((await request(failing, "POST", endpoint, { scope: "ALL" })).status, 503);
  assert.equal((await request(failing, "GET", "/api/v1/me/bid-notice-alerts?category=GENERAL")).data.counts.total, 6);
  assert.equal((await request(failing, "POST", endpoint, { scope: "ALL" })).data.releasedCount, 6);
});

test("correction-round fixture keeps the backend contract for single and corrected notices", async () => {
  const single = (await request(createBidsFixtureHandler("default"), "GET", "/api/v1/bid-notices/1/correction-rounds")).data;
  assert.equal(single.items.length, 1);
  assert.equal(single.items[0].current, true);
  const corrected = detailMapper.mapBidNoticeCorrectionRoundListResponse((await request(createBidsFixtureHandler("corrected"), "GET", "/api/v1/bid-notices/36/correction-rounds")).data);
  assert.deepEqual(corrected.items.map(item => [item.bidNoticeId, item.bidNtceOrd, item.current]), [[34, "002", false], [35, "001", false], [36, "000", true]]);
  assert.equal((await request(createBidsFixtureHandler("corrected-section-error"), "GET", "/api/v1/bid-notices/1/correction-rounds")).status, 503);
});

test("정정 미리보기에서 이전 차수와 최초 공고를 열고 최신으로 돌아오면 같은 공고의 현재 차수만 바뀐다", async () => {
  const handler = createBidsFixtureHandler("corrected");
  const get = async path => (await request(handler, "GET", "/api/v1/bid-notices/" + path)).data;
  const rounds = async id => detailMapper.mapBidNoticeCorrectionRoundListResponse(await get(id + "/correction-rounds")).items;
  const initial = await rounds(1);
  assert.deepEqual(initial.map(item => [item.bidNoticeId, item.bidNtceOrd]), [[1, "002"], [2, "001"], [3, "000"]]);
  for (const index of [0, 1, 0, 2, 0]) {
    const selected = initial[index];
    const id = selected.bidNoticeId;
    const items = await rounds(id);
    assert.deepEqual(items, initial.map(item => ({ ...item, current: item.bidNoticeId === id })));
    const detail = detailMapper.mapPublicBidDetailResponse(await get(id));
    assert.equal(detail.id, id);
    assert.deepEqual(detail.sourceKey, { bidNtceNo: initial[0].bidNtceNo, bidNtceOrd: selected.bidNtceOrd });
    assert.equal(detail.schedule.noticePublishedAt, selected.noticePublishedAt);
    assert.equal(detail.header.noticeChangedAt, selected.noticeChangedAt);
    assert.equal(detail.header.changeReason, selected.changeReason);
    assert.equal(detail.header.status, index === 2 ? "NORMAL" : "MODIFIED");
    assert.deepEqual(createBidsFixtureData("corrected", id).detailProps.detail, detail);
  }
});

test("정정 미리보기의 관련 공고는 다른 공고의 최신 차수이며 목록과 상세의 제목과 업종이 일치한다", async () => {
  const handler = createBidsFixtureHandler("corrected");
  const get = async path => (await request(handler, "GET", "/api/v1/bid-notices" + path)).data;
  const summaries = (await get("?size=100")).items;
  for (const id of [1, 2, 3, 4, 7, 10]) {
    const current = await get("/" + id);
    const related = detailMapper.mapRelatedBidNoticeResponse(await get(`/${id}/related-notices`)).items;
    assert.ok(related.length > 0);
    const numbers = new Set([current.sourceKey.bidNtceNo]);
    for (const card of related) {
      const summary = summaries.find(row => row.id === card.bidNoticeId);
      const detail = detailMapper.mapPublicBidDetailResponse(await get("/" + card.bidNoticeId));
      assert.equal(card.noticeName, detail.header.noticeName);
      assert.equal(card.bidType, detail.header.bidType);
      assert.equal(card.bidType, current.header.bidType);
      assert.equal(card.noticePublishedAt, detail.schedule.noticePublishedAt);
      assert.equal(summary.noticeName, card.noticeName);
      assert.deepEqual(summary.representativeIndustry, detail.eligibility.industries[0]);
      assert.equal(detail.eligibility.industries[0].code, current.eligibility.industries[0].code, `현재 공고(${id})와 관련 공고(${card.bidNoticeId})의 업종`);
      assert.deepEqual(detail.sourceKey, { bidNtceNo: summary.bidNtceNo, bidNtceOrd: "002" });
      assert.equal(numbers.has(summary.bidNtceNo), false);
      numbers.add(summary.bidNtceNo);
    }
  }
});

test("정정 미리보기의 기존 알림과 새로 등록한 알림은 같은 ID의 상세 공고와 차수, 일정이 같다", async () => {
  const handler = createBidsFixtureHandler("corrected");
  const endpoint = "/api/v1/me/bid-notice-alerts";
  assert.equal((await request(handler, "PUT", endpoint + "/8")).data.active, true);
  const alerts = [];
  for (const category of ["GENERAL", "CORRECTED", "CLOSED", "RESULT_COMPLETED"]) {
    alerts.push(...(await request(handler, "GET", endpoint + "?category=" + category)).data.content);
  }
  assert.deepEqual(alerts.map(row => row.bidNoticeId).sort(), [1, 2, 3, 4, 5, 6, 8]);
  for (const alert of alerts) {
    const detail = (await request(handler, "GET", "/api/v1/bid-notices/" + alert.bidNoticeId)).data;
    assert.deepEqual({ bidNtceNo: alert.bidNtceNo, bidNtceOrd: alert.bidNtceOrd }, detail.sourceKey);
    assert.equal(alert.noticeName, detail.header.noticeName);
    assert.equal(alert.status, detail.header.status);
    assert.equal(alert.category, detail.header.status === "MODIFIED" ? "CORRECTED" : "GENERAL");
    for (const field of ["bidBeginAt", "bidCloseAt", "openAt"]) assert.equal(alert[field], detail.schedule[field]);
  }
});

test("개찰 결과가 없는 취소 공고는 전체 목록에만 남고 개찰 목록과 건수에서는 빠진다", async () => {
  const handler = createBidsFixtureHandler("bid-alerts-cancelled");
  const endpoint = "/api/v1/bid-notices?view=RESULT&page=0&size=100";
  const detail = (await request(handler, "GET", "/api/v1/bid-notices/1/bid-results")).data;
  assert.equal(detail.completeness, "NOT_PUBLISHED");
  const all = (await request(handler, "GET", "/api/v1/bid-notices?view=ALL&size=100")).data;
  assert.equal(all.items.find(row => row.id === 1).resultSummary, null);
  const base = (await request(createBidsFixtureHandler("default"), "GET", endpoint)).data;
  const result = (await request(handler, "GET", endpoint)).data;
  assert.deepEqual(result.items.map(row => row.id), base.items.filter(row => row.id !== 1).map(row => row.id));
  assert.equal(result.totalElements, base.totalElements - 1);
});

test("취소 공고 미리보기에서 조회·해제·재등록 결과의 분류별 건수가 일치한다", async () => {
  const handler = createBidsFixtureHandler("bid-alerts-cancelled");
  const endpoint = "/api/v1/me/bid-notice-alerts";
  const cancelled = () => request(handler, "GET", `${endpoint}?category=CANCELLED`);
  const page = await cancelled();
  assert.deepEqual(page.data.counts, { total: 6, general: 5, corrected: 0, closed: 0, resultCompleted: 0, cancelled: 1 });
  assert.deepEqual(page.data.content.map(row => row.bidNoticeId), [1]);
  const alert = page.data.content[0];
  const list = (await request(handler, "GET", "/api/v1/bid-notices?view=ALL&size=100")).data.items;
  const summary = list.find(row => row.id === alert.bidNoticeId);
  const detail = (await request(handler, "GET", `/api/v1/bid-notices/${alert.bidNoticeId}`)).data;
  assert.deepEqual([alert.status, alert.progressState], ["CANCELLED", "CANCELLED"]);
  assert.deepEqual([summary.status, summary.progressState], [alert.status, alert.progressState]);
  assert.equal(detail.header.status, alert.status);
  assert.deepEqual(list.filter(row => row.progressState === "CANCELLED").map(row => row.id), [1]);
  assert.equal((await request(handler, "GET", `${endpoint}?category=CLOSED`)).data.totalElements, 0);
  const released = await request(handler, "POST", "/api/v1/me/bid-notice-alert-releases", { scope: "SELECTED", bidNoticeIds: [1] });
  assert.deepEqual(released.data.counts, { ...page.data.counts, total: 5, cancelled: 0 });
  assert.equal((await cancelled()).data.totalElements, 0);
  await request(handler, "PUT", `${endpoint}/1`);
  assert.deepEqual((await cancelled()).data.counts, page.data.counts);
});
