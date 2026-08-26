import assert from "node:assert/strict";
import test from "node:test";

import { BidApiError, fetchBidApiData } from "./api-client.ts";

async function withFetchMock(implementation, run) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "fetch");
  Object.defineProperty(globalThis, "fetch", { configurable: true, value: implementation });
  try {
    await run();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "fetch", descriptor);
    else delete globalThis.fetch;
  }
}

test("uses the configured Backend endpoint without cache", async () => {
  const calls = [];
  await withFetchMock(async (url, init) => {
    calls.push({ url: String(url), init });
    return { ok: true, status: 200, json: async () => ({ isSuccess: true, data: { items: [] } }) };
  }, async () => {
    assert.deepEqual(await fetchBidApiData("/api/v1/regions"), { items: [] });
  });

  assert.equal(new URL(calls[0].url).pathname, "/api/v1/regions");
  assert.equal(calls[0].init.cache, "no-store");
  assert.equal(new Headers(calls[0].init.headers).get("Authorization"), null);
});

test("keeps HTTP, API, malformed, and network failures distinct", async () => {
  await withFetchMock(async () => ({
    ok: false,
    status: 400,
    json: async () => ({ isSuccess: false, code: "INVALID_INPUT_VALUE", message: "bad query" }),
  }), async () => {
    await assert.rejects(fetchBidApiData("/bad"), (error) =>
      error instanceof BidApiError && error.kind === "HTTP" && error.status === 400 && error.code === "INVALID_INPUT_VALUE");
  });

  await withFetchMock(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ isSuccess: false, code: "FAILED" }),
  }), async () => {
    await assert.rejects(fetchBidApiData("/bad"), (error) => error instanceof BidApiError && error.kind === "API");
  });

  await withFetchMock(async () => ({ ok: true, status: 200, json: async () => ({ nope: true }) }), async () => {
    await assert.rejects(fetchBidApiData("/bad"), (error) => error instanceof BidApiError && error.kind === "MALFORMED_RESPONSE");
  });

  await withFetchMock(async () => { throw new Error("offline"); }, async () => {
    await assert.rejects(fetchBidApiData("/bad"), (error) => error instanceof BidApiError && error.kind === "NETWORK");
  });
});
