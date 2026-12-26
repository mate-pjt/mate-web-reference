import type { BidNoticeListApiResponse, BidNoticeSummaryApiResponse, PersonalBidNoticeFilterApiResponse, SavePersonalBidNoticeFilterApiRequest } from "@/data/bids/api-types";
import type { BidBaseAmountSectionApiResponse, BidNoticeCorrectionRoundListApiResponse, BidPurchaseItemSectionApiResponse, BidResultSectionApiResponse } from "@/data/bids/detail-api-types";
import type { AlertCategory, AlertCounts, BidAlert } from "@/data/bid-alerts/client";
import { mapPublicBidListResponse } from "@/data/bids/api-mapper";
import { mapPersonalBidNoticeFilterResponse } from "@/data/bids/api-mapper";
import { validateBidFilter } from "@/data/bids/filter-validation";
import { emptyPersonalBidNoticeFilter, readPublicBidListUrlState, buildPublicBidListQuery } from "@/features/bids/personal-filter-state";
import { previewIndustries, previewRegions, readReferenceBidDetail, readReferenceBids, readReferenceResult } from "@/data/reference-preview/bids";
import { createFigmaBidSummaryRows, mockFigmaBidListHref } from "./figma-bid-list";
import { withFigmaDetailValues } from "./figma-bid-detail";
import { findWorldNotice, findWorldOpening } from "./analysis-world";
import { readMenuNotice, withAnalysisNotice } from "./bid-analysis";
import { BID_ATTACHMENT_FIXTURE_NAME } from "@/data/reference-preview/bid-attachment-fixture";
import { readReferenceAlerts } from "@/data/reference-preview/reader";

// Only the explicitly mounted /preview/live boundary imports this module.
// These synthetic values are API DTOs, never a fallback for an unavailable live API.
const mockCollected = readReferenceBidDetail().amount.baseAmountCollectionState;
const mockNow = "2026-10-20T09:00:00+09:00";
const mockSchedule = {
  noticePublishedAt: "2026-10-19T09:00:00+09:00",
  bidQualificationRegistrationDeadlineAt: "2026-10-22T18:00:00+09:00",
  bidBeginAt: "2026-10-20T10:00:00+09:00",
  bidCloseAt: "2026-10-23T10:00:00+09:00",
  openAt: "2026-10-23T11:00:00+09:00",
};
const mockRegions = [
  ...previewRegions,
  { code: "30110", name: "동구", fullName: "대전광역시 동구", parentCode: "30", depth: 2 },
  { code: "30230", name: "대덕구", fullName: "대전광역시 대덕구", parentCode: "30", depth: 2 },
  { code: "48870", name: "함양군", fullName: "경상남도 함양군", parentCode: "48", depth: 2 },
  { code: "11110", name: "종로구", fullName: "서울특별시 종로구", parentCode: "11", depth: 2 },
];
const mockCompanyFilter = { ...emptyPersonalBidNoticeFilter(), bidTypes: ["CONSTRUCTION"] as const, regionCodes: ["48"], industryCodes: ["4991"] };
const ok = (data: unknown) => Response.json({ isSuccess: true, data });
const fail = (status: number, code: string, message: string) => Response.json({ isSuccess: false, code, message }, { status });
const has = (scenario: string, name: string) => scenario.toLowerCase().includes(name);

// 정정 예시에서 연속된 세 ID는 한 공고의 2차 정정, 1차 정정, 최초 공고다.
const correctionDates = [
  { noticeOrder: "002", noticePublishedAt: mockNow },
  { noticeOrder: "001", noticePublishedAt: "2026-10-18T09:00:00+09:00" },
  { noticeOrder: "000", noticePublishedAt: "2026-10-15T09:00:00+09:00" },
];
const correctedNotices = readReferenceBids().map(({ id }, index, rows) => {
  const offset = index % correctionDates.length;
  const latest = rows[index - offset];
  const round = correctionDates[offset];
  const original = round.noticeOrder === "000";
  return {
    ...latest, ...round, id, latestId: latest.id,
    status: original ? "NORMAL" as const : "MODIFIED" as const,
    noticeChangedAt: original ? null : round.noticePublishedAt,
    changeReason: original ? null : "개찰일시 변경",
  };
});

function cancelledNoticeState(scenario: string, id: number) {
  if (scenario === "bid-alerts-cancelled" && id === 1) {
    return { status: "CANCELLED", progressState: "CANCELLED" } as const;
  }
}

function mockSummaryRows(scenario: string, resultView = has(scenario, "result")): BidNoticeSummaryApiResponse[] {
  if (has(scenario, "empty")) return [];
  if (has(scenario, "figma")) return createFigmaBidSummaryRows(resultView);
  const corrected = has(scenario, "corrected");
  const rows = corrected ? correctedNotices : readReferenceBids();
  const listed = resultView ? rows.filter(row => !cancelledNoticeState(scenario, row.id)) : rows;
  return listed.map(row => ({
    id: row.id, bidNtceNo: row.noticeNumber, bidNtceOrd: row.noticeOrder, noticeName: row.noticeName,
    bidType: row.bidType, status: row.status,
    progressState: resultView ? "RESULT_AVAILABLE" : "OPEN",
    ...cancelledNoticeState(scenario, row.id),
    ...mockSchedule, noticePublishedAt: corrected ? row.noticePublishedAt : mockSchedule.noticePublishedAt, contractMethod: row.contractMethod, noticeAgencyName: row.noticeAgencyName,
    demandAgencyName: row.demandAgencyName, budgetAmount: row.budgetAmount, estimatedPrice: row.estimatedPrice,
    basePrice: row.row.baseAmount, baseAmountPublicationStatus: row.baseAmountPublicationStatus,
    baseAmountCollectionState: row.baseAmountCollectionState, aValueAcquisitionStatus: row.aValueAcquisitionStatus,
    lowerBoundRate: row.lowerBoundRate, lowerBoundRateStatus: row.lowerBoundRateStatus,
    participationRegionStatus: row.participationRegionStatus, participationRegionCount: row.participationRegionCount,
    participationRegionCollectionState: row.participationRegionCollectionState,
    participationRegionDisplayName: row.participationRegionDisplayName, participationRegions: row.participationRegions,
    representativeIndustry: row.representativeIndustry, industryCount: row.industryCount,
    licenseLimitStatus: row.licenseLimitStatus, licenseLimitCollectionState: row.licenseLimitCollectionState,
    resultSummary: resultView ? row.resultSummary : null, row: { ...row.row, kind: "CLASSIFICATION", bidClsfcNo: "1" },
  }));
}

type FilteredRow = Pick<BidNoticeSummaryApiResponse, "noticeName" | "bidNtceNo" | "noticeAgencyName" | "demandAgencyName" | "bidType" | "contractMethod" | "participationRegionDisplayName" | "participationRegionCount" | "basePrice" | "estimatedPrice" | "bidQualificationRegistrationDeadlineAt" | "bidBeginAt" | "bidCloseAt" | "openAt" | "resultSummary"> & { readonly representativeIndustry: { readonly code: string | null } | null };

/** 공고 목록의 조건에 맞는 공고. AI 예측 목록도 서버처럼 이 조건을 같이 쓴다. */
export function filterBidRows<Row extends FilteredRow>(rows: Row[], params: URLSearchParams): Row[] {
  const values = (key: string) => params.getAll(key).flatMap(value => value.split(",")).filter(Boolean);
  const keyword = (params.get("keyword") ?? "").trim().toLowerCase();
  if (keyword) rows = rows.filter(row => [row.noticeName, row.bidNtceNo, row.noticeAgencyName, row.demandAgencyName, ...(params.get("view") === "RESULT" ? [row.resultSummary?.openingFirstPlace?.companyName] : [])].some(value => value?.toLowerCase().includes(keyword)));
  for (const key of ["bidTypes", "contractMethods", "industryCodes", "regionCodes"] as const) {
    const selected = values(key);
    if (selected.length) rows = rows.filter(row => selected.includes(key === "bidTypes" ? row.bidType : key === "contractMethods" ? row.contractMethod ?? "" : key === "industryCodes" ? row.representativeIndustry?.code ?? "" : row.participationRegionDisplayName === "대전광역시" ? "30" : "48"));
  }
  const dateField = params.get("view") === "RESULT" ? "openAt" : params.get("dateType") === "BID_BEGIN" ? "bidBeginAt" : params.get("dateType") === "PARTICIPATION_DEADLINE" ? "bidQualificationRegistrationDeadlineAt" : "bidCloseAt";
  const from = params.get("dateFrom"), to = params.get("dateTo");
  if (from || to) rows = rows.filter(row => { const value = row[dateField]?.slice(0, 10); return value && (!from || value >= from) && (!to || value <= to); });
  const amountField = params.get("amountType") === "ESTIMATED_PRICE" ? "estimatedPrice" : "basePrice";
  if (params.has("amountMin")) rows = rows.filter(row => row[amountField] !== null && row[amountField]! >= Number(params.get("amountMin")));
  if (params.has("amountMax")) rows = rows.filter(row => row[amountField] !== null && row[amountField]! <= Number(params.get("amountMax")));
  if (params.has("successfulBidAmountMin")) rows = rows.filter(row => row.resultSummary?.successfulBidAmount != null && row.resultSummary.successfulBidAmount >= Number(params.get("successfulBidAmountMin")));
  if (params.has("successfulBidAmountMax")) rows = rows.filter(row => row.resultSummary?.successfulBidAmount != null && row.resultSummary.successfulBidAmount <= Number(params.get("successfulBidAmountMax")));
  // Fixtures use a fixed procurement window. No Date.now-dependent data changes.
  if (params.get("regionOnly") === "true") rows = rows.filter(row => row.participationRegionCount === 1);
  return params.get("jointContract") && params.get("jointContract") !== "ALL" ? [] : rows;
}

function listPage(scenario: string, params: URLSearchParams): BidNoticeListApiResponse {
  const rows = filterBidRows(mockSummaryRows(scenario, params.get("view") === "RESULT"), params);
  const page = Math.max(0, Number(params.get("page")) || 0), size = Math.max(1, Math.min(100, Number(params.get("size")) || 10));
  const view = params.get("view") ?? "ALL";
  rows.sort((a, b) => {
    if (view === "RESULT") return (b.openAt ?? "").localeCompare(a.openAt ?? "") || b.id - a.id;
    if (view === "ALL" && params.get("sort") !== "bidCloseAt,asc") {
      return (b.noticePublishedAt ?? "").localeCompare(a.noticePublishedAt ?? "") || b.id - a.id;
    }
    return (a.bidCloseAt ?? "").localeCompare(b.bidCloseAt ?? "") || b.id - a.id;
  });
  return { items: rows.slice(page * size, (page + 1) * size), page, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size), hasNext: (page + 1) * size < rows.length };
}

function mockAlert(scenario: string, id: number): BidAlert {
  const row = { ...readReferenceAlerts()[(id - 1) % 6], bidNoticeId: id };
  if (scenario === "bid-alerts-analysis" && id <= 3) return { ...row, progressState: "RESULT_AVAILABLE", category: "RESULT_COMPLETED" };
  const cancelled = cancelledNoticeState(scenario, id);
  return cancelled ? { ...row, ...cancelled, category: "CANCELLED" } : row;
}

function alertCounts(rows: BidAlert[]): AlertCounts {
  const count = (category: AlertCategory) => rows.filter(row => row.category === category).length;
  return {
    total: rows.length, general: count("GENERAL"), corrected: count("CORRECTED"),
    closed: count("CLOSED"), resultCompleted: count("RESULT_COMPLETED"), cancelled: count("CANCELLED"),
  };
}

function mockBidDetail(scenario: string, id: number) {
  const menuNotice = readMenuNotice(id);
  if (menuNotice) return menuNotice;
  const source = has(scenario, "analysis") || has(scenario, "price") ? withAnalysisNotice(readReferenceBidDetail(id)) : readReferenceBidDetail(id);
  if (has(scenario, "detail-source")) return withFigmaDetailValues(source);
  if (scenario.startsWith("bid-alerts-")) {
    const alert = mockAlert(scenario, id);
    return {
      ...source, id, sourceKey: { bidNtceNo: alert.bidNtceNo, bidNtceOrd: alert.bidNtceOrd },
      header: { ...source.header, noticeName: alert.noticeName, bidType: "CONSTRUCTION" as const, status: alert.category === "CANCELLED" ? "CANCELLED" as const : "NORMAL" as const },
      schedule: { ...source.schedule, bidBeginAt: alert.bidBeginAt, bidCloseAt: alert.bidCloseAt, openAt: alert.openAt },
      amount: { ...source.amount, estimatedPrice: 28250000 },
      procedure: { ...source.procedure, contractMethod: "LIMITED" as const },
      agencies: { ...source.agencies, demandAgency: { name: "경상남도 함양군", officerEmail: null } },
    };
  }
  const row = has(scenario, "figma") ? createFigmaBidSummaryRows().find(item => item.id === id) : undefined;
  if (row) return {
    ...source, id: row.id,
    sourceKey: { bidNtceNo: row.bidNtceNo, bidNtceOrd: row.bidNtceOrd },
    header: { ...source.header, noticeName: row.noticeName, bidType: row.bidType, status: row.status, noticeChangedAt: row.noticePublishedAt, changeReason: null, referenceNumber: null },
    schedule: { noticePublishedAt: row.noticePublishedAt, bidQualificationRegistrationDeadlineAt: null, bidBeginAt: null, bidCloseAt: row.bidCloseAt, openAt: null },
    amount: { ...source.amount, estimatedPrice: row.estimatedPrice, basePrice: row.basePrice, budgetAmount: row.budgetAmount },
    procedure: { ...source.procedure, contractMethod: row.contractMethod },
    agencies: { ...source.agencies, noticeAgency: { name: row.noticeAgencyName, officerName: null, officerPhone: null, officerEmail: null }, demandAgency: { name: null, officerEmail: null } },
    eligibility: { ...source.eligibility, industries: row.representativeIndustry ? [row.representativeIndustry] : [], participationRegionDisplayName: row.participationRegionDisplayName, participationRegions: row.participationRegions },
  };
  const round = has(scenario, "corrected") && correctedNotices.find(item => item.id === id);
  if (round) {
    const latest = readReferenceBidDetail(round.latestId);
    return {
      ...latest, id, sourceKey: { bidNtceNo: round.noticeNumber, bidNtceOrd: round.noticeOrder },
      schedule: { ...mockSchedule, noticePublishedAt: round.noticePublishedAt },
      header: { ...latest.header, status: round.status, noticeChangedAt: round.noticeChangedAt, changeReason: round.changeReason },
    };
  }
  return { ...source, schedule: mockSchedule, header: { ...source.header, status: "NORMAL" as const, noticeChangedAt: mockSchedule.noticePublishedAt, changeReason: null } };
}

function correctionRounds(scenario: string, detail: ReturnType<typeof mockBidDetail>): BidNoticeCorrectionRoundListApiResponse {
  if (has(scenario, "corrected")) {
    const items = correctedNotices.filter(row => row.noticeNumber === detail.sourceKey.bidNtceNo).map(row => ({
      bidNoticeId: row.id, bidNtceNo: row.noticeNumber, bidNtceOrd: row.noticeOrder,
      noticeChangedAt: row.noticeChangedAt, changeReason: row.changeReason,
      noticePublishedAt: row.noticePublishedAt, current: row.id === detail.id,
    }));
    if (items.length) return { items };
  }
  const original = detail.sourceKey.bidNtceOrd === "000";
  return { items: [{
    bidNoticeId: detail.id, ...detail.sourceKey, current: true,
    noticeChangedAt: original ? null : mockNow, changeReason: original ? null : "개찰일시 변경", noticePublishedAt: mockNow,
  }] };
}

export function createBidsFixtureData(scenario = "default", noticeId?: number) {
  const resultView = has(scenario, "result");
  const params = new URLSearchParams(resultView ? "view=RESULT" : has(scenario, "closing") ? "view=CLOSING_SOON" : "");
  if (has(scenario, "figma")) params.set("bidTypes", "CONSTRUCTION");
  const initialUrlState = readPublicBidListUrlState(params);
  const initialQuery = buildPublicBidListQuery(initialUrlState, null);
  const initialResult = mapPublicBidListResponse(listPage(scenario, new URLSearchParams({ ...Object.fromEntries(params), size: "10" })), initialQuery.view);
  const id = noticeId ?? (has(scenario, "goods") ? 4 : has(scenario, "service") ? 3 : 1);
  const detail = mockBidDetail(scenario, id);
  return {
    listFixtureHref: has(scenario, "figma") ? mockFigmaBidListHref : "/preview/live/bids?state=" + encodeURIComponent(scenario),
    listProps: { initialQuery, initialResult, initialUrlState, regions: mockRegions, regionError: false },
    detailProps: { detail, returnTo: "/bids" },
    homeBids: mapPublicBidListResponse(listPage(scenario, new URLSearchParams({ size: "9" })), "ALL").items,
  };
}

export function createBidsFixtureHandler(scenario: string, canImportCompany: () => boolean = () => true): (url: URL, init: RequestInit) => Promise<Response | null> {
  let personal: PersonalBidNoticeFilterApiResponse = {
    source: has(scenario, "matched") ? "COMPANY_DEFAULT" : "EMPTY_DEFAULT", version: null,
    canImportCompany: canImportCompany(),
    filter: has(scenario, "matched") ? structuredClone(mockCompanyFilter) : { ...emptyPersonalBidNoticeFilter(), bidTypes: has(scenario, "figma") ? ["CONSTRUCTION"] : [] },
  };
  const alerts = new Map<number, BidAlert>();
  const figmaAlerts = scenario.startsWith("bid-alerts-");
  const corrected = has(scenario, "corrected");
  const summaries = mockSummaryRows(corrected ? "corrected" : "default");
  function registerAlert(row: BidNoticeSummaryApiResponse, registeredAt: string, category: AlertCategory = corrected && row.status === "MODIFIED" ? "CORRECTED" : "GENERAL") {
    alerts.set(row.id, {
      bidNoticeId: row.id, bidNtceNo: row.bidNtceNo, bidNtceOrd: row.bidNtceOrd, noticeName: row.noticeName,
      category, status: category === "CORRECTED" ? "MODIFIED" : row.status,
      progressState: category === "CLOSED" ? "CLOSED" : category === "RESULT_COMPLETED" ? "RESULT_AVAILABLE" : row.progressState,
      bidBeginAt: row.bidBeginAt, bidCloseAt: row.bidCloseAt, openAt: row.openAt, registeredAt,
    });
  }
  let alertFailure = false;
  if (figmaAlerts && !has(scenario, "empty")) {
    const count = has(scenario, "many") || has(scenario, "page-error") ? 24 : 6;
    Array.from({ length: count }, (_, index) => ({
      ...mockAlert(scenario, index + 1),
      registeredAt: `2026-05-26T09:00:${String(59 - index).padStart(2, "0")}+09:00`,
    })).forEach(row => alerts.set(row.bidNoticeId, row));
  } else if (!has(scenario, "empty") && !has(scenario, "inactive")) {
    const categories: AlertCategory[] = ["GENERAL", "GENERAL", "GENERAL", "CORRECTED", "CLOSED", "RESULT_COMPLETED"];
    summaries.slice(0, 6).forEach((row, index) => registerAlert(row, `2026-10-20T09:00:0${5 - index}+09:00`, corrected ? undefined : categories[index]));
  }
  return async (url, init) => {
    const path = url.pathname, method = (init.method ?? "GET").toUpperCase();
    if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    if (method === "GET" && path === "/api/v1/bid-notices") return has(scenario, "list-error") ? fail(503, "SERVICE_UNAVAILABLE", "목 목록 조회 실패") : ok(listPage(scenario, url.searchParams));
    if (method === "GET" && path === "/api/v1/regions") return ok({ items: mockRegions });
    if (method === "GET" && path === "/api/v1/industries/categories") return ok({ categories: [
      ["GENERAL_CONSTRUCTION", "종합건설"],
      ["SPECIALTY_CONSTRUCTION", "전문건설"],
      ["ELECTRIC_COMM_FIRE", "전기/통신/소방"],
      ["FOREST_LANDSCAPE_HERITAGE", "산림/조경/문화재"],
    ].map(([code, name], index) => ({
      code, name, displayMode: "VISIBLE", sortOrder: index + 1,
      industryCount: previewIndustries.filter(item => item.categoryCodes.includes(code)).length,
    })) });
    if (method === "GET" && path === "/api/v1/industries") {
      const keyword = url.searchParams.get("keyword") ?? "", category = url.searchParams.get("categoryCode");
      const items = previewIndustries.filter(item => (!category || item.categoryCodes.includes(category)) && (!keyword || item.name.includes(keyword) || item.code.includes(keyword)));
      return ok({ items, totalCount: items.length });
    }
    if (path === "/api/v1/bid-notice-filters/current" && method === "GET") return has(scenario, "filter-error") ? fail(503, "SERVICE_UNAVAILABLE", "목 개인 필터 조회 실패") : ok({ ...personal, canImportCompany: canImportCompany() });
    if ((path === "/api/v1/bid-notice-filters/current" && method === "PUT") || (/^\/api\/v1\/bid-notice-filters\/current\/(reset|import-company)$/.test(path) && method === "POST")) {
      let body: SavePersonalBidNoticeFilterApiRequest;
      try { body = JSON.parse(String(init.body)); } catch { return fail(400, "C001", "요청 본문이 올바르지 않아요."); }
      if (!body || typeof body !== "object") return fail(400, "C001", "요청 본문이 올바르지 않아요.");
      if (body.expectedVersion !== personal.version) return fail(409, "C007", "다른 화면에서 변경되었어요.");
      if (path.endsWith("import-company") && !canImportCompany()) return fail(404, "CO001", "회사 정보가 필요해요.");
      const filter = path.endsWith("reset") ? emptyPersonalBidNoticeFilter() : path.endsWith("import-company") ? structuredClone(mockCompanyFilter) : body.filter;
      try { mapPersonalBidNoticeFilterResponse({ ...personal, filter }); if (validateBidFilter(filter)) throw new Error("Invalid filter"); } catch { return fail(400, "C001", "필터 값이 올바르지 않아요."); }
      personal = { ...personal, source: "SAVED", version: (personal.version ?? 0) + 1, filter, canImportCompany: canImportCompany() };
      return ok(personal);
    }
    if (path === "/api/v1/me/bid-notice-alerts" && method === "GET") {
      const page = Math.max(0, Number(url.searchParams.get("page")) || 0);
      if (has(scenario, "alerts-error") || (!alertFailure && (has(scenario, "bid-alerts-load-error") || (has(scenario, "bid-alerts-page-error") && page === 1)))) {
        alertFailure = true;
        return fail(503, "SERVICE_UNAVAILABLE", "목 공고 알림 조회 실패");
      }
      const category = url.searchParams.get("category") ?? "GENERAL";
      const all = [...alerts.values()].sort((a, b) => b.registeredAt.localeCompare(a.registeredAt) || b.bidNoticeId - a.bidNoticeId);
      const rows = all.filter(row => row.category === category);
      const size = Math.max(1, Number(url.searchParams.get("size")) || 20);
      return ok({ content: rows.slice(page * size, (page + 1) * size), category, page, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size), counts: alertCounts(all) });
    }
    if (path === "/api/v1/me/bid-notice-alert-releases" && method === "POST") {
      // Backend 일괄 해제 계약과 같은 검사: SELECTED는 양의 정수 1~1,000개, ALL은 scope만. 응답은 실제로 꺼진 수와 해제 뒤 counts.
      if (has(scenario, "mutation-error") || (has(scenario, "bid-alerts-release-error") && !alertFailure)) {
        alertFailure = true;
        return fail(503, "SERVICE_UNAVAILABLE", "목 일괄 알림 해제 실패");
      }
      let body;
      try { body = JSON.parse(String(init.body)); } catch { return fail(400, "C001", "요청 본문이 올바르지 않아요."); }
      const ids = body?.bidNoticeIds;
      const invalid = body?.scope === "ALL" ? Object.keys(body).some(key => key !== "scope")
        : body?.scope !== "SELECTED" || !Array.isArray(ids) || ids.length < 1 || ids.length > 1000 || ids.some(id => !Number.isSafeInteger(id) || id <= 0) || Object.keys(body).some(key => key !== "scope" && key !== "bidNoticeIds");
      if (invalid) return fail(400, "C001", "입력값이 올바르지 않아요.");
      const before = alerts.size;
      if (body.scope === "ALL") alerts.clear(); else ids.forEach((id: number) => alerts.delete(id));
      const all = [...alerts.values()];
      return ok({ releasedCount: before - alerts.size, counts: alertCounts(all) });
    }
    const alert = /^\/api\/v1\/me\/bid-notice-alerts\/(\d+)$/.exec(path);
    if (alert && ["GET", "PUT", "DELETE"].includes(method)) {
      const id = Number(alert[1]), row = (has(scenario, "figma") ? mockSummaryRows("figma") : summaries).find(item => item.id === id);
      if (!row) return fail(404, "BID_NOTICE_NOT_FOUND", "공고가 없어요.");
      if (method !== "GET" && has(scenario, "mutation-error")) return fail(503, "SERVICE_UNAVAILABLE", "목 알림 변경 실패");
      if (method === "DELETE" && has(scenario, "bid-alerts-partial-error") && id === 1 && !alertFailure) {
        alertFailure = true;
        return fail(503, "SERVICE_UNAVAILABLE", "목 단건 알림 해제 실패");
      }
      if (method === "DELETE") alerts.delete(id);
      if (method === "PUT" && !alerts.has(id)) {
        if (scenario === "bid-alerts-cancelled") alerts.set(id, { ...mockAlert(scenario, id), registeredAt: mockNow });
        else registerAlert(row, mockNow);
      }
      return ok({ bidNoticeId: id, active: alerts.has(id), registeredAt: alerts.get(id)?.registeredAt ?? null });
    }
    const match = /^\/api\/v1\/bid-notices\/(\d+)(?:\/(.*))?$/.exec(path);
    if (!match || method !== "GET") return null;
    const id = Number(match[1]), suffix = match[2] ?? "";
    if (id < 1 || (id > (has(scenario, "figma") ? 2719 : 36) && !readMenuNotice(id))) return fail(404, "BID_NOTICE_NOT_FOUND", "공고가 없어요.");
    const source = mockBidDetail(scenario, id);
    const detail = source;
    if (!suffix) return ok(detail);
    if (has(scenario, "section-error") && ["base-amounts", "purchase-items", "bid-results", "related-notices", "correction-rounds"].includes(suffix)) return fail(503, "SERVICE_UNAVAILABLE", "목 세부정보 조회 실패");
    if (suffix === "attachments") return has(scenario, "attachment-list-error") ? fail(503, "SERVICE_UNAVAILABLE", "목 첨부 목록 조회 실패") : ok({ bidNoticeId: id, attachments: has(scenario, "detail-source") ? [1, 2, 3].map(attachmentId => ({ attachmentId, fileOrder: attachmentId, fileName: BID_ATTACHMENT_FIXTURE_NAME, previewType: "HWPX" })) : [] });
    if (suffix === "correction-rounds") return ok(correctionRounds(scenario, detail));
    if (suffix === "construction-capability-limits") return ok({ bidNoticeId: id, limits: [] });
    const priceRange = (findWorldOpening(id) ?? findWorldNotice(id))?.agency.range ?? 3;
    if (suffix === "base-amounts") return ok({
      bidNoticeId: id, businessType: source.header.bidType, scope: "NOTICE", requestedBidClsfcNo: null,
      publicationStatus: "PUBLISHED", classificationCatalogAvailability: "PROVIDED", lastCompleteSnapshotAt: mockNow, sectionCollectionState: mockCollected,
      items: [{ bidClsfcNo: null, observedAt: mockNow, availability: "PROVIDED", baseAmount: source.amount.basePrice, evaluationBaseAmount: null, pureConstructionCost: source.amount.pureConstructionCost, availableAmount: null, baseAmountOpenedAt: mockNow, sourceInputAt: mockNow, reservePriceRangeBeginRate: -priceRange, reservePriceRangeEndRate: priceRange, difficultyCoefficient: null, otherGeneralExpenseBaseRate: null, generalManagementBaseRate: null, profitBaseRate: null, laborCostBaseRate: null, environmentConservationCost: null, subcontractPaymentGuaranteeFee: null, remark1: null, remark2: null }],
    } satisfies BidBaseAmountSectionApiResponse);
    if (suffix === "purchase-items") {
      const goods = source.header.bidType === "GOODS";
      const sourceValues = has(scenario, "detail-source");
      const quantity = sourceValues ? 2 : 100, unitPrice = sourceValues ? 54133200 : 1000000;
      return ok({ bidNoticeId: id, businessType: source.header.bidType, status: goods ? "HAS_ROWS" : "NO_ROWS", sectionCollectionState: mockCollected, sourceVersionAt: mockNow, lastSuccessfulCollectedAt: mockNow,
        summary: { itemCount: goods ? 1 : 0, totalQuantity: goods ? quantity : null, totalQuantityAvailability: goods ? "PROVIDED" : "NOT_APPLICABLE", totalAmount: goods ? quantity * unitPrice : null, totalAmountAvailability: goods ? "PROVIDED" : "NOT_APPLICABLE", minUnitPrice: goods ? unitPrice : null, maxUnitPrice: goods ? unitPrice : null, unitPriceRangeAvailability: goods ? "PROVIDED" : "NOT_APPLICABLE" },
        items: goods ? [{ bidClsfcNo: "1", productSequenceNo: 1, itemClassificationNo: sourceValues ? null : "00000000", itemClassificationName: sourceValues ? null : "급식실 비품", detailedItemNo: sourceValues ? null : "0000000000", detailedItemName: sourceValues ? null : "급식용 식탁", specification: sourceValues ? "규격서 참조" : "6인용", specificationType: "TEXT", quantity, unit: sourceValues ? "set" : "개", unitPrice, unitPriceAvailability: "PROVIDED", deliveryDeadline: sourceValues ? null : "2026-12-01", deliveryDays: null, deliveryPlace: sourceValues ? null : "학교 급식실", deliveryCondition: null }] : [],
        page: 0, size: 100, totalElements: goods ? 1 : 0, totalPages: goods ? 1 : 0,
      } satisfies BidPurchaseItemSectionApiResponse);
    }
    const result = readReferenceResult();
    if (suffix === "bid-results") return ok({ bidNoticeId: id, sectionCollectionState: mockCollected, completeness: has(scenario, "result") ? "RESULTS_AVAILABLE" : "NOT_PUBLISHED", noticeLevelState: { resultStatus: "NOT_PUBLISHED", plannedOpenAt: mockSchedule.openAt, recheck: null }, results: has(scenario, "result") ? [result.result] : [], classificationStates: [] } satisfies BidResultSectionApiResponse);
    if (/^bid-results\/\d+\/participants$/.test(suffix)) {
      const page = Math.max(0, Number(url.searchParams.get("page")) || 0), size = Math.max(1, Number(url.searchParams.get("size")) || 50);
      return ok({ bidNoticeId: id, bidResultId: result.result.bidResultId, participants: result.participants.slice(page * size, (page + 1) * size), page, size, totalElements: result.participants.length, totalPages: Math.ceil(result.participants.length / size), hasNext: (page + 1) * size < result.participants.length });
    }
    if (suffix === "related-notices") {
      const related = summaries.filter(row => {
        if (row.id === id || row.bidType !== detail.header.bidType) return false;
        if (!corrected) return true;
        return row.bidNtceNo !== detail.sourceKey.bidNtceNo
          && row.bidNtceOrd === correctionDates[0].noticeOrder
          && detail.eligibility.industries.some(({ code }) => code && code === row.representativeIndustry?.code);
      });
      const items = related.slice(0, 3).map(row => ({
        bidNoticeId: row.id, bidClsfcNo: null, knownClassificationCount: 1, noticeName: row.noticeName, bidType: row.bidType,
        participationRegionDisplayName: row.participationRegionDisplayName, noticePublishedAt: row.noticePublishedAt,
        projectAmount: row.budgetAmount, projectAmountAvailability: "PROVIDED",
      }));
      return ok({ relationType: "INDUSTRY", items, page: 0, size: 3, hasNext: false });
    }
    return null;
  };
}
