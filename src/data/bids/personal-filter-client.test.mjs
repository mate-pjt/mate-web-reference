import assert from "node:assert/strict";
import test from "node:test";

import { BidApiError } from "./api-client.ts";
import {
  getPersonalBidNoticeFilter,
  importCompanyPersonalBidNoticeFilter,
  resetPersonalBidNoticeFilter,
  savePersonalBidNoticeFilter,
} from "./personal-filter-client.ts";

const EMPTY_FILTER = {
  bidTypes: [],
  regionCodes: [],
  industryCodes: [],
  contractMethods: [],
  dateType: null,
  dateFrom: null,
  dateTo: null,
  amountType: null,
  amountMin: null,
  amountMax: null,
  regionOnly: false,
  jointContract: "ALL",
};

function success(data) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ isSuccess: true, data }),
  };
}

async function withFetchMock(implementation, run) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "fetch");
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: implementation,
  });
  try {
    await run();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "fetch", descriptor);
    else delete globalThis.fetch;
  }
}

test("uses all four authenticated no-store personal filter contracts", async () => {
  const calls = [];
  const abort = new AbortController();
  await withFetchMock(async (url, init) => {
    calls.push({ url: String(url), init });
    return success({
      source: "SAVED",
      version: calls.length,
      canImportCompany: true,
      filter: EMPTY_FILTER,
    });
  }, async () => {
    await getPersonalBidNoticeFilter("access-token", abort.signal);
    await savePersonalBidNoticeFilter("access-token", 1, EMPTY_FILTER, abort.signal);
    await resetPersonalBidNoticeFilter("access-token", 2, abort.signal);
    await importCompanyPersonalBidNoticeFilter("access-token", 3, abort.signal);
  });

  assert.deepEqual(
    calls.map(({ url, init }) => [new URL(url).pathname, init.method ?? "GET"]),
    [
      ["/api/v1/bid-notice-filters/current", "GET"],
      ["/api/v1/bid-notice-filters/current", "PUT"],
      ["/api/v1/bid-notice-filters/current/reset", "POST"],
      ["/api/v1/bid-notice-filters/current/import-company", "POST"],
    ],
  );
  calls.forEach(({ init }) => {
    assert.equal(init.cache, "no-store");
    assert.equal(init.credentials, "include");
    assert.equal(init.signal, abort.signal);
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer access-token");
  });
  assert.deepEqual(JSON.parse(calls[1].init.body), {
    expectedVersion: 1,
    filter: EMPTY_FILTER,
  });
  assert.deepEqual(JSON.parse(calls[2].init.body), { expectedVersion: 2 });
  assert.deepEqual(JSON.parse(calls[3].init.body), { expectedVersion: 3 });
  assert.equal("allowedIndustryCodes" in JSON.parse(calls[1].init.body).filter, false);
});

test("preserves 409, 404, and 401 status for controller policy", async () => {
  for (const status of [409, 404, 401]) {
    await withFetchMock(async () => ({
      ok: false,
      status,
      json: async () => ({ isSuccess: false, code: `ERROR_${status}` }),
    }), async () => {
      await assert.rejects(
        getPersonalBidNoticeFilter("access-token"),
        (error) => error instanceof BidApiError &&
          error.status === status &&
          error.code === `ERROR_${status}`,
      );
    });
  }
});

test("rejects malformed personal filter source and version combinations", async () => {
  await withFetchMock(async () => success({
    source: "SAVED",
    version: null,
    canImportCompany: false,
    filter: EMPTY_FILTER,
  }), async () => {
    await assert.rejects(getPersonalBidNoticeFilter("access-token"), /requires version/);
  });

  await withFetchMock(async () => success({
    source: "EMPTY_DEFAULT",
    version: 1,
    canImportCompany: false,
    filter: EMPTY_FILTER,
  }), async () => {
    await assert.rejects(getPersonalBidNoticeFilter("access-token"), /must not have version/);
  });
});
