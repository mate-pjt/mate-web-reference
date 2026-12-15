import assert from "node:assert/strict";
import test from "node:test";
import { serializePublicBidListQuery } from "../../data/bids/query.ts";

import {
  buildPublicBidListQuery,
  defaultPublicBidListSort,
  emptyExplicitPersonalBidNoticeFilter,
  emptyPersonalBidNoticeFilter,
  mergePersonalFilter,
  readPublicBidListUrlState,
  serializePublicBidListUrlState,
} from "./personal-filter-state.ts";

function url(overrides = {}) {
  const view = overrides.view ?? "ALL";
  return {
    view,
    sort: overrides.sort ?? defaultPublicBidListSort(view),
    page: 1,
    size: 10,
    explicitFilter: emptyExplicitPersonalBidNoticeFilter(),
    ...overrides,
  };
}

function snapshot(filter, overrides = {}) {
  return {
    source: "SAVED",
    version: 4,
    canImportCompany: true,
    filter,
    ...overrides,
  };
}

for (const view of ["ALL", "CLOSING_SOON"]) {
  test(`${view} 조회에서 저장값과 URL을 합친 금액이 모두 비면 종류도 보내지 않는다`, () => {
    const filter = { ...emptyPersonalBidNoticeFilter(), amountType: "BASE_PRICE" };
    const query = (params, saved) => {
      const state = readPublicBidListUrlState(new URLSearchParams({ view, ...params }));
      return serializePublicBidListQuery(buildPublicBidListQuery(state, snapshot(saved)));
    };
    for (const request of [query({}, filter), query({ amountMax: "" }, { ...filter, amountMax: 100 })]) {
      assert.equal(request.has("amountType"), false);
      assert.equal(request.has("amountMin"), false);
      assert.equal(request.has("amountMax"), false);
    }
    assert.equal(filter.amountType, "BASE_PRICE");
  });
}

test("URL이 금액 0원 또는 금액 종류만 지정하면 저장된 나머지 조건은 유지한다", () => {
  const filter = { ...emptyPersonalBidNoticeFilter(), amountType: "BASE_PRICE" };
  for (const field of ["amountMin", "amountMax"]) {
    const state = readPublicBidListUrlState(new URLSearchParams({ [field]: "0" }));
    const request = serializePublicBidListQuery(buildPublicBidListQuery(state, snapshot(filter)));
    assert.equal(request.get(field), "0");
    assert.equal(request.get("amountType"), "BASE_PRICE");
  }
  const state = readPublicBidListUrlState(new URLSearchParams("view=CLOSING_SOON&amountType=ESTIMATED_PRICE"));
  const request = serializePublicBidListQuery(buildPublicBidListQuery(state, snapshot({ ...filter, amountMax: 100 })));
  assert.equal(request.get("amountType"), "ESTIMATED_PRICE");
  assert.equal(request.get("amountMax"), "100");
});

test("RESULT award bounds round-trip independently of personal filter and other views", () => {
  const state = readPublicBidListUrlState(new URLSearchParams("view=RESULT&successfulBidAmountMin=0&successfulBidAmountMax=100"));
  assert.equal(buildPublicBidListQuery(state, null).successfulBidAmountMin, 0);
  assert.equal(buildPublicBidListQuery(state, null).successfulBidAmountMax, 100);
  assert.equal(serializePublicBidListUrlState(state).get("successfulBidAmountMin"), "0");
  assert.equal(buildPublicBidListQuery({ ...state, view: "ALL", sort: "bidCloseAt,asc" }, null).successfulBidAmountMax, undefined);
  assert.throws(() => readPublicBidListUrlState(new URLSearchParams("view=RESULT&successfulBidAmountMin=-1")), /non-negative/);
});

test("URL explicit fields override only their matching personal values", () => {
  const personal = {
    ...emptyPersonalBidNoticeFilter(),
    bidTypes: ["GOODS"],
    regionCodes: ["30"],
    industryCodes: ["0037"],
    dateType: "BID_CLOSE",
    dateFrom: "2026-08-01",
    jointContract: "AVAILABLE",
  };
  const explicit = {
    fields: ["bidTypes", "regionCodes", "dateFrom"],
    filter: {
      ...emptyPersonalBidNoticeFilter(),
      bidTypes: ["SERVICE"],
      regionCodes: [],
      dateFrom: "2026-08-10",
    },
  };

  assert.deepEqual(mergePersonalFilter(explicit, snapshot(personal)), {
    ...personal,
    bidTypes: ["SERVICE"],
    regionCodes: [],
    dateFrom: "2026-08-10",
  });
});

test("SAVED empty is authoritative and never falls back to company defaults", () => {
  const savedEmpty = snapshot(emptyPersonalBidNoticeFilter(), {
    source: "SAVED",
    version: 8,
    canImportCompany: true,
  });

  assert.deepEqual(
    mergePersonalFilter(emptyExplicitPersonalBidNoticeFilter(), savedEmpty),
    emptyPersonalBidNoticeFilter(),
  );
  assert.equal(savedEmpty.source, "SAVED");
  assert.equal(savedEmpty.version, 8);
});

test("tab, keyword, page, and size stay URL-only while filter builds Backend query", () => {
  const query = buildPublicBidListQuery(
    url({ view: "CLOSING_SOON", keyword: "학교", page: 3, size: 20 }),
    snapshot({
      ...emptyPersonalBidNoticeFilter(),
      bidTypes: ["CONSTRUCTION"],
      regionCodes: ["11"],
    }),
  );

  assert.equal(query.view, "CLOSING_SOON");
  assert.equal(query.keyword, "학교");
  assert.equal(query.page, 3);
  assert.equal(query.size, 20);
  assert.deepEqual(query.bidTypes, ["CONSTRUCTION"]);
  assert.deepEqual(query.regionCodes, ["11"]);
  assert.equal("allowedIndustryCodes" in query, false);
});

test("Backend defaults are never automatically serialized into the URL", () => {
  const companyDefault = snapshot({
    ...emptyPersonalBidNoticeFilter(),
    bidTypes: ["GOODS"],
    regionCodes: ["30"],
    industryCodes: ["0037"],
  }, { source: "COMPANY_DEFAULT", version: null });
  const initialUrl = url({ keyword: "환경", page: 2 });

  const effective = buildPublicBidListQuery(initialUrl, companyDefault);
  const serialized = serializePublicBidListUrlState(initialUrl);

  assert.deepEqual(effective.bidTypes, ["GOODS"]);
  assert.equal(serialized.get("keyword"), "환경");
  assert.equal(serialized.get("page"), "2");
  assert.equal(serialized.has("bidTypes"), false);
  assert.equal(serialized.has("regionCodes"), false);
  assert.equal(serialized.has("industryCodes"), false);
});

test("RESULT keeps the saved date range but omits its non-result dateType", () => {
  const effective = buildPublicBidListQuery(
    url({ view: "RESULT" }),
    snapshot({
      ...emptyPersonalBidNoticeFilter(),
      dateType: "BID_CLOSE",
      dateFrom: "2026-08-01",
      dateTo: "2026-08-31",
    }),
  );

  assert.equal(effective.dateType, undefined);
  assert.equal(effective.dateFrom, "2026-08-01");
  assert.equal(effective.dateTo, "2026-08-31");
  assert.equal(readPublicBidListUrlState(new URLSearchParams("view=RESULT")).view, "RESULT");
});

test("CLOSING_SOON always uses the Backend three-day window and ignores saved dates", () => {
  const effective = buildPublicBidListQuery(
    url({ view: "CLOSING_SOON" }),
    snapshot({
      ...emptyPersonalBidNoticeFilter(),
      dateType: "BID_CLOSE",
      dateFrom: "2026-01-01",
      dateTo: "2026-12-31",
    }),
  );
  assert.equal(effective.dateType, undefined);
  assert.equal(effective.dateFrom, undefined);
  assert.equal(effective.dateTo, undefined);
});

test("an explicitly empty URL collection remains distinguishable from an absent field", () => {
  const explicitEmpty = url({
    explicitFilter: {
      fields: ["regionCodes"],
      filter: emptyPersonalBidNoticeFilter(),
    },
  });

  const params = serializePublicBidListUrlState(explicitEmpty);
  assert.equal(params.has("regionCodes"), true);
  assert.equal(params.get("regionCodes"), "");
});

test("URL parser records only actually present filter keys and keeps URL-only values separate", () => {
  const params = new URLSearchParams();
  params.set("view", "CLOSING_SOON");
  params.set("keyword", "  소방  ");
  params.set("page", "2");
  params.set("size", "20");
  params.append("bidTypes", "GOODS");
  params.append("regionCodes", "");
  params.set("regionOnly", "false");

  const parsed = readPublicBidListUrlState(params);
  assert.equal(parsed.view, "CLOSING_SOON");
  assert.equal(parsed.keyword, "소방");
  assert.equal(parsed.page, 2);
  assert.equal(parsed.size, 20);
  assert.deepEqual(parsed.explicitFilter.fields, [
    "bidTypes",
    "regionCodes",
    "regionOnly",
  ]);
  assert.deepEqual(parsed.explicitFilter.filter.bidTypes, ["GOODS"]);
  assert.deepEqual(parsed.explicitFilter.filter.regionCodes, []);
  assert.equal(parsed.explicitFilter.filter.regionOnly, false);
  assert.equal(parsed.explicitFilter.fields.includes("industryCodes"), false);
});

test("URL parser rejects unsupported runtime values", () => {
  assert.throws(
    () => readPublicBidListUrlState(new URLSearchParams("view=RECOMMENDED")),
    /view/,
  );
  assert.throws(
    () => readPublicBidListUrlState(new URLSearchParams("bidTypes=UNKNOWN")),
    /bidTypes/,
  );
  assert.throws(
    () => readPublicBidListUrlState(new URLSearchParams("regionOnly=yes")),
    /regionOnly/,
  );
});

test("일반 목록은 게시일 최신순을 기본으로 사용하고 명시한 마감일순만 API에 전달한다", () => {
  const initial = readPublicBidListUrlState(new URLSearchParams("bidTypes=CONSTRUCTION"));
  assert.equal(initial.sort, "noticePublishedAt,desc");
  const nextPage = serializePublicBidListUrlState({ ...initial, page: 2 });
  const query = buildPublicBidListQuery(readPublicBidListUrlState(nextPage), null);
  const params = serializePublicBidListQuery(query);
  assert.equal(params.get("view"), "ALL");
  assert.equal(params.has("sort"), false);
  assert.equal(params.get("page"), "1");
  assert.equal(params.get("bidTypes"), "CONSTRUCTION");
  assert.equal(serializePublicBidListQuery({ ...query, sort: "bidCloseAt,asc" }).get("sort"), "bidCloseAt,asc");
  assert.throws(() => serializePublicBidListQuery({ ...query, view: "CLOSING_SOON" }), /sort/);
});

test("sort is URL-only, restores allowed values, and rejects a view mismatch", () => {
  const parsed = readPublicBidListUrlState(
    new URLSearchParams("sort=bidCloseAt%2Casc"),
  );
  assert.equal(parsed.sort, "bidCloseAt,asc");
  assert.equal(buildPublicBidListQuery(parsed, null).sort, "bidCloseAt,asc");
  assert.equal(
    serializePublicBidListUrlState(parsed).get("sort"),
    "bidCloseAt,asc",
  );
  assert.equal(
    readPublicBidListUrlState(new URLSearchParams("view=RESULT")).sort,
    "openAt,desc",
  );
  assert.throws(
    () => readPublicBidListUrlState(
      new URLSearchParams("view=RESULT&sort=bidCloseAt%2Casc"),
    ),
    /sort/,
  );
  assert.throws(
    () => readPublicBidListUrlState(
      new URLSearchParams("sort=estimatedPrice%2Cdesc"),
    ),
    /sort/,
  );
});

test("협상계약을 저장한 경우 전체 탭의 표시 조건에서만 제외하고 다른 계약방법과 지역은 유지한다", () => {
  const saved = snapshot({ ...emptyPersonalBidNoticeFilter(), contractMethods: ["GENERAL", "NEGOTIATED"], regionCodes: ["11"] });
  for (const view of ["CLOSING_SOON", "ALL", "RESULT"]) {
    const query = buildPublicBidListQuery(url({ view }), saved);
    assert.deepEqual(query.contractMethods, view === "ALL" ? ["GENERAL"] : ["GENERAL", "NEGOTIATED"]);
    assert.deepEqual(query.regionCodes, ["11"]);
  }
  assert.deepEqual(saved.filter.contractMethods, ["GENERAL", "NEGOTIATED"]);
});

test("마감과 개찰의 URL은 협상계약을 복원하고 전체 탭을 공유할 때에는 제외한다", () => {
  for (const view of ["CLOSING_SOON", "RESULT"]) {
    const query = new URLSearchParams({ view, contractMethods: "NEGOTIATED", regionCodes: "11" });
    const state = readPublicBidListUrlState(query);
    assert.deepEqual(buildPublicBidListQuery(state, null).contractMethods, ["NEGOTIATED"]);
    assert.deepEqual(serializePublicBidListUrlState(state).getAll("contractMethods"), ["NEGOTIATED"]);
    const all = serializePublicBidListUrlState({ ...state, view: "ALL", sort: defaultPublicBidListSort("ALL") });
    assert.ok(!all.getAll("contractMethods").includes("NEGOTIATED"));
    assert.deepEqual(all.getAll("regionCodes"), ["11"]);
  }
});
