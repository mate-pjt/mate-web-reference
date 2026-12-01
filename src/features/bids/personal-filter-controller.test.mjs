import assert from "node:assert/strict";
import test from "node:test";

import { BidApiError } from "../../data/bids/api-client.ts";
import {
  emptyExplicitPersonalBidNoticeFilter,
  emptyPersonalBidNoticeFilter,
  buildPublicBidListQuery,
  defaultPublicBidListSort,
} from "./personal-filter-state.ts";
import {
  canShowCompanyFilterImport,
  PersonalBidFilterController,
} from "./personal-filter-controller.ts";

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
    version: 1,
    canImportCompany: true,
    filter,
    ...overrides,
  };
}

function result(label = "initial") {
  return {
    items: [],
    page: 1,
    size: 10,
    totalCount: label.length,
    totalPages: 0,
    hasNext: false,
  };
}

function authentication(token = "refreshed-token", accountId = 7) {
  return {
    accessToken: token,
    tokenType: "Bearer",
    expiresInSeconds: 600,
    account: { id: accountId, email: "owner@example.com" },
    companyContext: null,
    companyOnboarding: { status: "NOT_STARTED", availableActions: [] },
  };
}

function dependencies(overrides = {}) {
  const empty = snapshot(emptyPersonalBidNoticeFilter());
  return {
    getFilter: async () => empty,
    saveFilter: async (_token, _version, filter) => snapshot(filter, { version: 2 }),
    resetFilter: async () => snapshot(emptyPersonalBidNoticeFilter(), { version: 2 }),
    importCompanyFilter: async () => empty,
    refreshSession: async () => authentication(),
    acceptAuthentication: () => undefined,
    loadBidList: async () => result("loaded"),
    ...overrides,
  };
}

function controller(deps, initialUrl = url()) {
  const initialQuery = buildPublicBidListQuery(initialUrl, null);
  return new PersonalBidFilterController(
    initialUrl,
    initialQuery,
    result(),
    deps,
  );
}

test("unauthenticated public entry never calls the personal endpoint", async () => {
  let personalCalls = 0;
  let listCalls = 0;
  const subject = controller(dependencies({
    getFilter: async () => { personalCalls += 1; throw new Error("unexpected"); },
    loadBidList: async () => { listCalls += 1; return result("loaded"); },
  }));

  await subject.setSession({ status: "unauthenticated" });

  assert.equal(personalCalls, 0);
  assert.equal(listCalls, 0);
  assert.equal(subject.getState().personalStatus, "idle");
  assert.equal(canShowCompanyFilterImport(subject.getState()), false);
  subject.dispose();
});

test("a common-fetch recovery failure must not trigger a second refresh", async () => {
  let refreshes = 0;
  const error = new BidApiError("HTTP", "expired", { status: 401, sessionRecoveryAttempted: true });
  const subject = controller(dependencies({ getFilter: async () => { throw error; }, refreshSession: async () => { refreshes++; return authentication(); } }));
  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "expired" });
  assert.equal(refreshes, 0); assert.equal(subject.getState().personalStatus, "error");
  subject.dispose();
});

test("invalid URL ranges become list error state without an uncaught rejection", async () => {
  let calls = 0;
  const subject = controller(dependencies({ loadBidList: async () => { calls++; return result(); } }));
  const next = url({ explicitFilter: { fields: ["amountType", "amountMin", "amountMax"], filter: { ...emptyPersonalBidNoticeFilter(), amountType: "BASE_PRICE", amountMin: 200, amountMax: 100 } } });
  await subject.setUrlState(next);
  assert.equal(calls, 0); assert.equal(subject.getState().listStatus, "error");
  subject.dispose();
});

test("authenticated hydration fetches personal state once and refetches list only when query changes", async () => {
  let personalCalls = 0;
  const listQueries = [];
  const company = snapshot({
    ...emptyPersonalBidNoticeFilter(),
    bidTypes: ["GOODS"],
  }, { source: "COMPANY_DEFAULT", version: null });
  const subject = controller(dependencies({
    getFilter: async () => { personalCalls += 1; return company; },
    loadBidList: async (query) => { listQueries.push(query); return result("company"); },
  }));

  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "token" });

  assert.equal(personalCalls, 1);
  assert.equal(listQueries.length, 1);
  assert.deepEqual(listQueries[0].bidTypes, ["GOODS"]);
  assert.equal(subject.getState().listStatus, "ready");
  assert.equal(canShowCompanyFilterImport(subject.getState()), true);
  subject.dispose();

  let unchangedListCalls = 0;
  const sameSubject = controller(dependencies({
    loadBidList: async () => { unchangedListCalls += 1; return result("unexpected"); },
  }));
  await sameSubject.setSession({ status: "authenticated", accountId: 7, accessToken: "token" });
  assert.equal(unchangedListCalls, 0);
  sameSubject.dispose();
});

test("effect cleanup 중 중단된 hydration은 같은 인증 session으로 다시 시작한다", async () => {
  let personalCalls = 0;
  const company = snapshot({
    ...emptyPersonalBidNoticeFilter(),
    regionCodes: ["30230"],
  }, { source: "COMPANY_DEFAULT", version: null });
  const subject = controller(dependencies({
    getFilter: async (_token, signal) => {
      personalCalls += 1;
      if (personalCalls > 1) return company;
      return new Promise((_resolve, reject) => {
        signal.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        );
      });
    },
  }));
  const session = { status: "authenticated", accountId: 7, accessToken: "token" };

  const interrupted = subject.setSession(session);
  await Promise.resolve();
  subject.dispose();
  await subject.setSession(session);
  await interrupted;

  assert.equal(personalCalls, 2);
  assert.equal(subject.getState().personalStatus, "ready");
  assert.deepEqual(subject.getState().committed.filter.regionCodes, ["30230"]);
  subject.dispose();
});

test("effect cleanup restarts an interrupted list with the same URL without duplicating a live request", async () => {
  let calls = 0;
  let finishOld;
  let oldSignal;
  const subject = controller(dependencies({
    loadBidList: async (_query, signal) => {
      calls++;
      if (calls === 1) {
        oldSignal = signal;
        return new Promise(resolve => { finishOld = resolve; });
      }
      return result("fresh-list");
    },
  }));
  const next = url({ explicitFilter: { fields: ["bidTypes"], filter: { ...emptyPersonalBidNoticeFilter(), bidTypes: ["CONSTRUCTION"] } } });
  const interrupted = subject.setUrlState(next);
  try {
    await subject.setUrlState(next);
    assert.equal(calls, 1, "the original request is still live");
    subject.dispose();
    assert.equal(oldSignal.aborted, true);
    await subject.setSession({ status: "unauthenticated" });
    assert.equal(calls, 2, "an aborted same-query request must restart");
    assert.equal(subject.getState().listStatus, "ready");
    assert.deepEqual(subject.getState().effectiveQuery.bidTypes, ["CONSTRUCTION"]);
    finishOld(result("stale"));
    await interrupted;
    assert.equal(subject.getState().listResult.totalCount, "fresh-list".length);
  } finally {
    finishOld?.(result("stale"));
    await interrupted;
    subject.dispose();
  }
});

test("a 401 reuses one refresh and retries with the refreshed provider token", async () => {
  const tokens = [];
  const accepted = [];
  let refreshCalls = 0;
  const subject = controller(dependencies({
    getFilter: async (token) => {
      tokens.push(token);
      if (tokens.length === 1) {
        throw new BidApiError("HTTP", "expired", { status: 401 });
      }
      return snapshot(emptyPersonalBidNoticeFilter());
    },
    refreshSession: async () => { refreshCalls += 1; return authentication(); },
    acceptAuthentication: (value) => accepted.push(value),
  }));

  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "expired-token" });

  assert.deepEqual(tokens, ["expired-token", "refreshed-token"]);
  assert.equal(refreshCalls, 1);
  assert.equal(accepted.length, 1);
  assert.equal(subject.getState().personalStatus, "ready");
  subject.dispose();
});

test("save does not commit or refetch before the Backend success response", async () => {
  let resolveSave;
  const savePromise = new Promise((resolve) => { resolveSave = resolve; });
  let listCalls = 0;
  const initial = snapshot(emptyPersonalBidNoticeFilter());
  const draft = { ...emptyPersonalBidNoticeFilter(), regionCodes: ["11"] };
  const initialUrl = url({
    page: 4,
    explicitFilter: {
      fields: ["bidTypes"],
      filter: {
        ...emptyPersonalBidNoticeFilter(),
        bidTypes: ["GOODS"],
      },
    },
  });
  const subject = controller(dependencies({
    getFilter: async () => initial,
    saveFilter: async () => savePromise,
    loadBidList: async () => { listCalls += 1; return result("saved"); },
  }), initialUrl);
  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "token" });

  const pending = subject.save(draft);
  assert.equal(subject.getState().pendingOperation, "save");
  assert.deepEqual(subject.getState().committed, initial);
  assert.equal(subject.getState().urlState.page, 4);
  assert.deepEqual(subject.getState().urlState.explicitFilter.fields, ["bidTypes"]);
  assert.equal(listCalls, 0);

  resolveSave(snapshot(draft, { version: 2 }));
  assert.equal(await pending, true);
  assert.equal(subject.getState().pendingOperation, null);
  assert.deepEqual(subject.getState().committed.filter.regionCodes, ["11"]);
  assert.equal(subject.getState().urlState.page, 1);
  assert.deepEqual(subject.getState().urlState.explicitFilter.fields, []);
  assert.equal(listCalls, 1);
  subject.dispose();
});

test("bootstrap GET must finish before save, reset, or import requests can start", async () => {
  let resolveGet;
  const pendingGet = new Promise((resolve) => { resolveGet = resolve; });
  const mutationCalls = [];
  const subject = controller(dependencies({
    getFilter: async () => pendingGet,
    saveFilter: async () => { mutationCalls.push("save"); throw new Error("unexpected"); },
    resetFilter: async () => { mutationCalls.push("reset"); throw new Error("unexpected"); },
    importCompanyFilter: async () => { mutationCalls.push("import"); throw new Error("unexpected"); },
  }));
  const bootstrap = subject.setSession({
    status: "authenticated",
    accountId: 7,
    accessToken: "token",
  });

  assert.equal(subject.getState().personalStatus, "loading");
  await assert.rejects(
    subject.save(emptyPersonalBidNoticeFilter()),
    /must be ready/,
  );
  await assert.rejects(subject.reset(), /must be ready/);
  await assert.rejects(subject.importCompany(), /must be ready/);
  assert.deepEqual(mutationCalls, []);

  resolveGet(snapshot(emptyPersonalBidNoticeFilter()));
  await bootstrap;
  assert.equal(subject.getState().personalStatus, "ready");
  subject.dispose();
});

test("409 preserves the failed draft, reloads latest committed state, and refetches its list without retrying save", async () => {
  const original = snapshot({
    ...emptyPersonalBidNoticeFilter(),
    regionCodes: ["30"],
  }, { version: 2 });
  const latest = snapshot({
    ...emptyPersonalBidNoticeFilter(),
    regionCodes: ["11"],
  }, { version: 3 });
  const draft = {
    ...emptyPersonalBidNoticeFilter(),
    regionCodes: ["26"],
  };
  let getCalls = 0;
  let saveCalls = 0;
  const listQueries = [];
  const subject = controller(dependencies({
    getFilter: async () => {
      getCalls += 1;
      return getCalls === 1 ? original : latest;
    },
    saveFilter: async () => {
      saveCalls += 1;
      throw new BidApiError("HTTP", "conflict", { status: 409 });
    },
    loadBidList: async (query) => {
      listQueries.push(query);
      return result(`list-${listQueries.length}`);
    },
  }));
  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "token" });
  listQueries.length = 0;

  assert.equal(await subject.save(draft), false);

  assert.equal(saveCalls, 1);
  assert.equal(getCalls, 2);
  assert.deepEqual(subject.getState().committed, latest);
  assert.deepEqual(subject.getState().conflict, {
    operation: "save",
    draft,
    latest,
  });
  assert.equal(listQueries.length, 1);
  assert.deepEqual(listQueries[0].regionCodes, ["11"]);
  subject.dispose();
});

test("reset success clears explicit filter URL state and returns to page one", async () => {
  const initialUrl = url({
    page: 3,
    explicitFilter: {
      fields: ["regionCodes"],
      filter: {
        ...emptyPersonalBidNoticeFilter(),
        regionCodes: ["30"],
      },
    },
  });
  const listQueries = [];
  const subject = controller(dependencies({
    resetFilter: async () => snapshot(emptyPersonalBidNoticeFilter(), { version: 2 }),
    loadBidList: async (query) => {
      listQueries.push(query);
      return result("reset");
    },
  }), initialUrl);
  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "token" });
  listQueries.length = 0;

  await subject.reset();

  assert.equal(subject.getState().urlState.page, 1);
  assert.deepEqual(subject.getState().urlState.explicitFilter.fields, []);
  assert.equal(listQueries.length, 1);
  assert.deepEqual(listQueries[0].regionCodes, []);
  assert.equal(listQueries[0].page, 1);
  subject.dispose();
});

test("import 404 keeps the current result and only hides import after authoritative GET", async () => {
  const before = snapshot({
    ...emptyPersonalBidNoticeFilter(),
    industryCodes: ["0037"],
  }, { canImportCompany: true });
  const after = { ...before, canImportCompany: false };
  let getCalls = 0;
  let listCalls = 0;
  const subject = controller(dependencies({
    getFilter: async () => {
      getCalls += 1;
      return getCalls === 1 ? before : after;
    },
    importCompanyFilter: async () => {
      throw new BidApiError("HTTP", "company missing", { status: 404 });
    },
    loadBidList: async () => { listCalls += 1; return result("loaded"); },
  }));
  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "token" });
  const resultBefore = subject.getState().listResult;
  listCalls = 0;

  assert.equal(await subject.importCompany(), false);

  assert.equal(getCalls, 2);
  assert.equal(subject.getState().committed.canImportCompany, false);
  assert.equal(canShowCompanyFilterImport(subject.getState()), false);
  assert.equal(subject.getState().personalError.status, 404);
  assert.deepEqual(subject.getState().listResult, resultBefore);
  assert.equal(listCalls, 0);
  subject.dispose();
});

test("late list responses cannot overwrite the newest URL request", async () => {
  const pending = [];
  const subject = controller(dependencies({
    loadBidList: (query, signal) => new Promise((resolve) => {
      pending.push({ query, signal, resolve });
    }),
  }));
  await subject.setSession({ status: "unauthenticated" });

  const firstUrl = url({ keyword: "first" });
  const secondUrl = url({ keyword: "second" });
  const first = subject.setUrlState(firstUrl);
  const second = subject.setUrlState(secondUrl);
  assert.equal(pending[0].signal.aborted, true);

  pending[1].resolve(result("second"));
  await second;
  pending[0].resolve(result("first"));
  await first;

  assert.equal(subject.getState().effectiveQuery.keyword, "second");
  assert.equal(subject.getState().listResult.totalCount, "second".length);
  subject.dispose();
});

test("loading a new tab keeps the previous result view until that response succeeds", async () => {
  let resolveResult;
  const subject = controller(dependencies({
    loadBidList: () => new Promise((resolve) => { resolveResult = resolve; }),
  }));
  await subject.setSession({ status: "unauthenticated" });

  const pending = subject.setUrlState(url({ view: "RESULT" }));
  assert.equal(subject.getState().listStatus, "loading");
  assert.equal(subject.getState().listView, "ALL");

  resolveResult(result("result"));
  await pending;
  assert.equal(subject.getState().listStatus, "ready");
  assert.equal(subject.getState().listView, "RESULT");
  subject.dispose();
});

test("result award bounds reach the list request and are omitted after switching views", async () => {
  const queries = [];
  const subject = controller(dependencies({ loadBidList: async (query) => { queries.push(query); return result("loaded"); } }));
  await subject.setSession({ status: "unauthenticated" });
  const selected = url({ view: "RESULT", keyword: "1순위", successfulBidAmountMin: 0, successfulBidAmountMax: 100 });
  await subject.setUrlState(selected);
  assert.equal(queries.at(-1).keyword, "1순위");
  assert.equal(queries.at(-1).successfulBidAmountMin, 0);
  assert.equal(queries.at(-1).successfulBidAmountMax, 100);
  await subject.setUrlState({ ...selected, view: "ALL", sort: defaultPublicBidListSort("ALL") });
  assert.equal(queries.at(-1).view, "ALL");
  assert.equal(queries.at(-1).successfulBidAmountMin, undefined);
  assert.equal(queries.at(-1).successfulBidAmountMax, undefined);
  subject.dispose();
});

test("logout aborts an in-flight mutation so its late success cannot restore personal state", async () => {
  let resolveSave;
  const pendingSave = new Promise((resolve) => { resolveSave = resolve; });
  const initial = snapshot({
    ...emptyPersonalBidNoticeFilter(),
    bidTypes: ["GOODS"],
  });
  const subject = controller(dependencies({
    getFilter: async () => initial,
    saveFilter: async () => pendingSave,
  }));
  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "token" });

  const mutation = subject.save({
    ...emptyPersonalBidNoticeFilter(),
    bidTypes: ["SERVICE"],
  });
  await subject.setSession({ status: "unauthenticated" });
  resolveSave(snapshot({
    ...emptyPersonalBidNoticeFilter(),
    bidTypes: ["SERVICE"],
  }, { version: 2 }));
  await mutation;

  assert.equal(subject.getState().sessionStatus, "unauthenticated");
  assert.equal(subject.getState().committed, null);
  assert.equal(subject.getState().pendingOperation, null);
  subject.dispose();
});

test("same effective query still advances the committed list URL identity", async () => {
  let listCalls = 0;
  const subject = controller(dependencies({
    loadBidList: async () => { listCalls += 1; return result("unexpected"); },
  }));
  await subject.setSession({ status: "unauthenticated" });
  const equivalentUrl = url({
    explicitFilter: {
      fields: ["regionCodes"],
      filter: emptyPersonalBidNoticeFilter(),
    },
  });

  await subject.setUrlState(equivalentUrl);

  assert.equal(listCalls, 0);
  assert.deepEqual(subject.getState().listUrlState, equivalentUrl);
  subject.dispose();
});

test("personal hydration failure can retry without hiding the public result", async () => {
  let getCalls = 0;
  const before = result("public");
  const subject = new PersonalBidFilterController(
    url(),
    buildPublicBidListQuery(url(), null),
    before,
    dependencies({
      getFilter: async () => {
        getCalls += 1;
        if (getCalls === 1) throw new Error("temporary");
        return snapshot({
          ...emptyPersonalBidNoticeFilter(),
          bidTypes: ["GOODS"],
        });
      },
    }),
  );
  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "token" });
  assert.equal(subject.getState().personalStatus, "error");
  assert.deepEqual(subject.getState().listResult, before);

  await subject.retryPersonalFilter();

  assert.equal(getCalls, 2);
  assert.equal(subject.getState().personalStatus, "ready");
  assert.deepEqual(subject.getState().effectiveQuery.bidTypes, ["GOODS"]);
  subject.dispose();
});

test("same account and token provider echo is a no-op during a refreshed mutation", async () => {
  let getCalls = 0;
  let saveCalls = 0;
  let subject;
  const deps = dependencies({
    getFilter: async () => {
      getCalls += 1;
      return snapshot(emptyPersonalBidNoticeFilter());
    },
    saveFilter: async (token, _version, filter) => {
      saveCalls += 1;
      if (token === "expired-token") {
        throw new BidApiError("HTTP", "expired", { status: 401 });
      }
      return snapshot(filter, { version: 2 });
    },
    refreshSession: async () => authentication("refreshed-token"),
    acceptAuthentication: (value) => {
      void subject.setSession({
        status: "authenticated",
        accountId: value.account.id,
        accessToken: value.accessToken,
      });
    },
  });
  subject = controller(deps);
  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "expired-token" });
  const draft = { ...emptyPersonalBidNoticeFilter(), bidTypes: ["SERVICE"] };

  assert.equal(await subject.save(draft), true);
  await Promise.resolve();

  assert.equal(saveCalls, 2);
  assert.equal(getCalls, 1);
  assert.deepEqual(subject.getState().committed.filter.bidTypes, ["SERVICE"]);
  assert.equal(subject.getState().personalStatus, "ready");
  subject.dispose();
});

test("mutation success uses the latest URL-only state instead of its start snapshot", async () => {
  let resolveSave;
  const pendingSave = new Promise((resolve) => { resolveSave = resolve; });
  const subject = controller(dependencies({
    saveFilter: async () => pendingSave,
  }), url({ keyword: "before", page: 3, size: 10 }));
  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "token" });

  const mutation = subject.save({
    ...emptyPersonalBidNoticeFilter(),
    bidTypes: ["GOODS"],
  });
  await subject.setUrlState(url({
    view: "RESULT",
    keyword: "latest",
    page: 5,
    size: 30,
  }));
  resolveSave(snapshot({
    ...emptyPersonalBidNoticeFilter(),
    bidTypes: ["GOODS"],
  }, { version: 2 }));

  assert.equal(await mutation, true);
  assert.deepEqual(subject.getState().urlState, url({
    view: "RESULT",
    keyword: "latest",
    page: 1,
    size: 30,
  }));
  subject.dispose();
});

test("RESULT temporary amount or keyword reset never mutates an unchanged personal filter", async () => {
  let resets = 0;
  const initialUrl = url({ view: "RESULT", successfulBidAmountMax: 100, keyword: "업체", page: 3 });
  const subject = controller(dependencies({ resetFilter: async () => { resets++; throw new Error("unexpected reset"); } }), initialUrl);
  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "token" });
  assert.equal(await subject.reset(true), true);
  assert.equal(resets, 0);
  assert.equal(subject.getState().urlState.successfulBidAmountMax, undefined);
  assert.equal(subject.getState().urlState.keyword, undefined);
  assert.equal(subject.getState().urlState.page, 1);
  subject.dispose();
});

test("RESULT reset still clears a personal filter when common conditions are active", async () => {
  let resets = 0;
  const saved = snapshot({ ...emptyPersonalBidNoticeFilter(), regionCodes: ["30"] });
  const subject = controller(dependencies({ getFilter: async () => saved, resetFilter: async () => { resets++; return snapshot(emptyPersonalBidNoticeFilter(), { version: 2 }); } }), url({ view: "RESULT", successfulBidAmountMax: 100 }));
  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "token" });
  assert.equal(await subject.reset(), true);
  assert.equal(resets, 1);
  subject.dispose();
});

test("search-condition reset clears keyword only after Backend success", async () => {
  let resetFails = true;
  const initialUrl = url({ keyword: "소방", page: 4 });
  const subject = controller(dependencies({
    resetFilter: async () => {
      if (resetFails) throw new Error("failed");
      return snapshot(emptyPersonalBidNoticeFilter(), { version: 2 });
    },
  }), initialUrl);
  await subject.setSession({ status: "authenticated", accountId: 7, accessToken: "token" });

  assert.equal(await subject.reset(true), false);
  assert.equal(subject.getState().urlState.keyword, "소방");
  assert.equal(subject.getState().urlState.page, 4);

  resetFails = false;
  assert.equal(await subject.reset(true), true);
  assert.equal(subject.getState().urlState.keyword, undefined);
  assert.equal(subject.getState().urlState.page, 1);
  subject.dispose();
});
