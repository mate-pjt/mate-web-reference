import type { AuthenticationResponse } from "../../data/auth/api-types";
import { refreshBrowserSession } from "../../data/auth/client.ts";
import { BidApiError } from "../../data/bids/api-client.ts";
import type {
  PersonalBidNoticeFilterSnapshot,
  PersonalBidNoticeFilterValues,
  PublicBidListQuery,
  PublicBidListResult,
  PublicBidListUrlState,
} from "../../data/bids/contracts";
import {
  getPersonalBidNoticeFilter,
  importCompanyPersonalBidNoticeFilter,
  resetPersonalBidNoticeFilter,
  savePersonalBidNoticeFilter,
} from "../../data/bids/personal-filter-client.ts";
import {
  buildPublicBidListQuery,
  clearExplicitPersonalBidNoticeFilters,
  mergePersonalFilter,
  type PersonalFilterConflict,
  type PersonalFilterOperation,
  samePublicBidListQuery,
  serializePublicBidListUrlState,
} from "./personal-filter-state.ts";

export type PersonalFilterSession =
  | { readonly status: "loading" | "unauthenticated" | "error" }
  | {
      readonly status: "authenticated";
      readonly accountId: number;
      readonly accessToken: string;
    };

export type PersonalBidFilterControllerState = {
  readonly sessionStatus: PersonalFilterSession["status"];
  readonly personalStatus: "idle" | "loading" | "ready" | "error";
  readonly committed: PersonalBidNoticeFilterSnapshot | null;
  readonly conflict: PersonalFilterConflict | null;
  readonly pendingOperation: PersonalFilterOperation | null;
  readonly personalError: unknown;
  readonly urlState: PublicBidListUrlState;
  readonly effectiveQuery: PublicBidListQuery;
  readonly listStatus: "ready" | "loading" | "error";
  /** listResult와 같은 응답에서 확정된 view다. loading 중 새 query와 섞지 않는다. */
  readonly listView: PublicBidListQuery["view"];
  readonly listUrlState: PublicBidListUrlState;
  readonly listResult: PublicBidListResult;
  readonly listError: unknown;
};

export function canShowCompanyFilterImport(
  state: PersonalBidFilterControllerState,
): boolean {
  return state.sessionStatus === "authenticated" &&
    state.personalStatus === "ready" &&
    state.committed?.canImportCompany === true;
}

export type PersonalBidFilterControllerDependencies = {
  readonly getFilter: typeof getPersonalBidNoticeFilter;
  readonly saveFilter: typeof savePersonalBidNoticeFilter;
  readonly resetFilter: typeof resetPersonalBidNoticeFilter;
  readonly importCompanyFilter: typeof importCompanyPersonalBidNoticeFilter;
  readonly refreshSession: () => Promise<AuthenticationResponse>;
  readonly acceptAuthentication: (authentication: AuthenticationResponse) => void;
  readonly loadBidList: (
    query: PublicBidListQuery,
    signal: AbortSignal,
  ) => Promise<PublicBidListResult>;
};

type Listener = (state: PersonalBidFilterControllerState) => void;

export function browserPersonalFilterDependencies(
  acceptAuthentication: (authentication: AuthenticationResponse) => void,
  loadBidList: PersonalBidFilterControllerDependencies["loadBidList"],
): PersonalBidFilterControllerDependencies {
  return {
    getFilter: getPersonalBidNoticeFilter,
    saveFilter: savePersonalBidNoticeFilter,
    resetFilter: resetPersonalBidNoticeFilter,
    importCompanyFilter: importCompanyPersonalBidNoticeFilter,
    refreshSession: refreshBrowserSession,
    acceptAuthentication,
    loadBidList,
  };
}

/**
 * 개인 필터와 공개 목록의 비동기 순서만 조정한다.
 * React·router·표시 문구는 알지 못하며 Step 3 UI가 subscribe해서 사용한다.
 */
export class PersonalBidFilterController {
  private state: PersonalBidFilterControllerState;
  private readonly dependencies: PersonalBidFilterControllerDependencies;
  private session: PersonalFilterSession = { status: "loading" };
  /** `committed`를 받아 온 계정. 화면을 떠나 `dispose`한 뒤에도 남겨 같은 계정이 돌아왔는지 가린다. */
  private filterAccountId: number | null = null;
  private readonly listeners = new Set<Listener>();
  private personalRevision = 0;
  private listRevision = 0;
  private mutationRevision = 0;
  private personalAbort: AbortController | null = null;
  private listAbort: AbortController | null = null;
  private mutationAbort: AbortController | null = null;

  constructor(
    initialUrlState: PublicBidListUrlState,
    initialQuery: PublicBidListQuery,
    initialResult: PublicBidListResult,
    dependencies: PersonalBidFilterControllerDependencies,
  ) {
    this.dependencies = dependencies;
    this.state = {
      sessionStatus: "loading",
      personalStatus: "idle",
      committed: null,
      conflict: null,
      pendingOperation: null,
      personalError: null,
      urlState: initialUrlState,
      effectiveQuery: initialQuery,
      listStatus: "ready",
      listView: initialQuery.view,
      listUrlState: initialUrlState,
      listResult: initialResult,
      listError: null,
    };
  }

  getState(): PersonalBidFilterControllerState {
    return this.state;
  }

  /**
   * 같은 사람이 같은 주소로 돌아왔고 마지막 목록을 다 받았으면, 떠나기 전 화면을 그대로 이어 쓸 수 있다.
   * 받는 중이었다면 화면에는 이전 조건의 목록이 남아 있다. 계정이 바뀌는 중이었다면 앞사람의 목록이므로 이어 쓰지 않는다.
   */
  canResume(urlState: PublicBidListUrlState, accountId: number | null): boolean {
    return this.state.listStatus === "ready" &&
      this.filterAccountId === accountId &&
      serializePublicBidListUrlState(this.state.urlState).toString() ===
        serializePublicBidListUrlState(urlState).toString();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async setSession(session: PersonalFilterSession): Promise<void> {
    const previousSession = this.session;
    if (sameSession(previousSession, session)) return;

    const sessionChanged = previousSession.status !== session.status ||
      (previousSession.status === "authenticated" &&
        session.status === "authenticated" &&
        (previousSession.accountId !== session.accountId ||
          previousSession.accessToken !== session.accessToken));
    this.session = session;
    if (sessionChanged) {
      this.mutationRevision += 1;
      this.mutationAbort?.abort();
      if (this.state.pendingOperation !== null) {
        this.patch({ pendingOperation: null });
      }
    }

    if (session.status !== "authenticated") {
      this.personalRevision += 1;
      this.personalAbort?.abort();
      this.filterAccountId = null;
      this.patch({
        sessionStatus: session.status,
        personalStatus: session.status === "error" ? "error" : "idle",
        committed: null,
        conflict: null,
        personalError: null,
      });
      if (session.status === "unauthenticated") {
        await this.applyCommitted(null);
      }
      return;
    }

    const accountChanged = this.filterAccountId !== session.accountId;
    this.filterAccountId = session.accountId;
    await this.hydratePersonalFilter(accountChanged);
  }

  async retryPersonalFilter(): Promise<void> {
    if (this.session.status !== "authenticated") return;
    await this.hydratePersonalFilter(false);
  }

  private async hydratePersonalFilter(accountChanged: boolean): Promise<void> {
    const abort = new AbortController();
    this.personalRevision += 1;
    const currentRevision = this.personalRevision;
    this.personalAbort?.abort();
    this.personalAbort = abort;
    this.patch({
      sessionStatus: "authenticated",
      personalStatus: "loading",
      committed: accountChanged ? null : this.state.committed,
      conflict: accountChanged ? null : this.state.conflict,
      personalError: null,
    });
    if (accountChanged) void this.applyCommitted(null);

    try {
      const snapshot = await this.withOneSessionRefresh(
        (accessToken) => this.dependencies.getFilter(accessToken, abort.signal),
        abort.signal,
      );
      if (currentRevision !== this.personalRevision || abort.signal.aborted) return;
      this.patch({ personalStatus: "ready", committed: snapshot });
      await this.applyCommitted(snapshot);
    } catch (error) {
      if (currentRevision !== this.personalRevision || isAbort(error)) return;
      this.patch({ personalStatus: "error", personalError: error });
    }
  }

  async setUrlState(urlState: PublicBidListUrlState): Promise<void> {
    this.patch({ urlState });
    await this.applyCommitted(this.state.committed);
  }

  save(
    draft: PersonalBidNoticeFilterValues,
  ): Promise<boolean> {
    return this.mutate(
      "save",
      draft,
      (accessToken, signal) =>
        this.dependencies.saveFilter(
          accessToken,
          this.state.committed?.version ?? null,
          draft,
          signal,
        ),
    );
  }

  async reset(clearKeyword = false): Promise<boolean> {
    const url = this.state.urlState;
    const filter = mergePersonalFilter(url.explicitFilter, this.state.committed);
    const hasCommonConditions = filter.bidTypes.some(type => type !== "CONSTRUCTION") ||
      filter.regionCodes.length > 0 || filter.industryCodes.length > 0 ||
      filter.contractMethods.length > 0 || filter.regionOnly || filter.jointContract !== "ALL" ||
      filter.dateType !== null || filter.dateFrom !== null || filter.dateTo !== null ||
      filter.amountType !== null || filter.amountMin !== null || filter.amountMax !== null;
    const hasTemporaryCondition = url.successfulBidAmountMin !== undefined ||
      url.successfulBidAmountMax !== undefined || (clearKeyword && Boolean(url.keyword));
    if (url.view === "RESULT" && hasTemporaryCondition && !hasCommonConditions) {
      await this.setUrlState({ ...url, page: 1, keyword: clearKeyword ? undefined : url.keyword, successfulBidAmountMin: undefined, successfulBidAmountMax: undefined });
      return true;
    }
    return this.mutate(
      "reset",
      null,
      (accessToken, signal) =>
        this.dependencies.resetFilter(
          accessToken,
          this.state.committed?.version ?? null,
          signal,
        ),
      clearKeyword,
    );
  }

  importCompany(): Promise<boolean> {
    return this.mutate(
      "import-company",
      null,
      (accessToken, signal) =>
        this.dependencies.importCompanyFilter(
          accessToken,
          this.state.committed?.version ?? null,
          signal,
        ),
    );
  }

  retryList(): Promise<void> {
    return this.applyCommitted(this.state.committed, true);
  }

  dispose() {
    this.personalRevision += 1;
    this.listRevision += 1;
    this.mutationRevision += 1;
    this.personalAbort?.abort();
    this.listAbort?.abort();
    this.mutationAbort?.abort();
    this.personalAbort = null;
    this.listAbort = null;
    this.mutationAbort = null;

    // 개발 모드에서 effect가 정리된 뒤 같은 controller가 다시 연결될 수 있으므로
    // 다음 session 전달을 새 연결로 인식하게 한다. listener 해제는 subscribe의 반환 함수가 맡는다.
    this.session = { status: "loading" };
  }

  private async mutate(
    operation: PersonalFilterOperation,
    draft: PersonalBidNoticeFilterValues | null,
    request: (
      accessToken: string,
      signal: AbortSignal,
    ) => Promise<PersonalBidNoticeFilterSnapshot>,
    clearKeywordAfterSuccess = false,
  ) {
    if (this.session.status !== "authenticated") {
      throw new Error("authenticated session is required");
    }
    if (this.state.personalStatus !== "ready") {
      throw new Error("personal filter must be ready before mutation");
    }
    if (this.state.pendingOperation !== null) {
      throw new Error("personal filter mutation is already pending");
    }

    const revision = ++this.mutationRevision;
    const abort = new AbortController();
    this.mutationAbort = abort;
    this.patch({ pendingOperation: operation, personalError: null });

    try {
      const snapshot = await this.withOneSessionRefresh(
        (accessToken) => request(accessToken, abort.signal),
        abort.signal,
      );
      if (revision !== this.mutationRevision || abort.signal.aborted) return false;
      const urlAfterSuccess = clearExplicitPersonalBidNoticeFilters(
        this.state.urlState,
      );
      this.patch({
        pendingOperation: null,
        committed: snapshot,
        conflict: null,
        personalStatus: "ready",
        urlState: clearKeywordAfterSuccess
          ? { ...urlAfterSuccess, keyword: undefined }
          : urlAfterSuccess,
      });
      await this.applyCommitted(snapshot);
      return true;
    } catch (error) {
      if (revision !== this.mutationRevision || isAbort(error)) return false;
      this.patch({ pendingOperation: null, personalError: error });

      if (isStatus(error, 409)) {
        this.patch({ conflict: { operation, draft, latest: null } });
        await this.reconcileAfterMutationFailure(true);
      } else if (operation === "import-company" && isStatus(error, 404)) {
        await this.reconcileAfterMutationFailure(false);
      }
      return false;
    }
  }

  private async reconcileAfterMutationFailure(preserveConflict: boolean) {
    if (this.session.status !== "authenticated") return;
    const revision = ++this.personalRevision;
    const abort = new AbortController();
    this.personalAbort?.abort();
    this.personalAbort = abort;

    try {
      const latest = await this.withOneSessionRefresh(
        (accessToken) => this.dependencies.getFilter(accessToken, abort.signal),
        abort.signal,
      );
      if (revision !== this.personalRevision || abort.signal.aborted) return;
      this.patch({
        committed: latest,
        personalStatus: "ready",
        conflict: preserveConflict && this.state.conflict
          ? { ...this.state.conflict, latest }
          : this.state.conflict,
      });
      await this.applyCommitted(latest);
    } catch {
      // mutation 오류가 사라지지 않도록 재동기화 실패는 현재 성공 상태를 덮지 않는다.
    }
  }

  private async applyCommitted(
    snapshot: PersonalBidNoticeFilterSnapshot | null,
    force = false,
  ) {
    let query: ReturnType<typeof buildPublicBidListQuery>;
    let unchanged: boolean;
    try {
      query = buildPublicBidListQuery(this.state.urlState, snapshot);
      unchanged = samePublicBidListQuery(query, this.state.effectiveQuery);
    } catch (error) {
      this.patch({ listStatus: "error", listError: error });
      return;
    }
    // Effect cleanup cancels the request but preserves the displayed state.
    // A reconnected controller must resume that same query instead of staying loading.
    const interruptedLoading = this.state.listStatus === "loading" &&
      (!this.listAbort || this.listAbort.signal.aborted);
    if (!force && unchanged && !interruptedLoading) {
      // 같은 주소가 다시 전달돼도 조회 중이거나 실패했다면 화면에는 이전 결과가 남아 있다.
      if (this.state.listStatus !== "ready") return;
      this.patch({
        effectiveQuery: query,
        listUrlState: this.state.urlState,
      });
      return;
    }

    const revision = ++this.listRevision;
    const abort = new AbortController();
    this.listAbort?.abort();
    this.listAbort = abort;
    this.patch({ effectiveQuery: query, listStatus: "loading", listError: null });

    try {
      const result = await this.dependencies.loadBidList(query, abort.signal);
      if (revision !== this.listRevision || abort.signal.aborted) return;
      this.patch({
        listStatus: "ready",
        listView: query.view,
        listUrlState: this.state.urlState,
        listResult: result,
      });
    } catch (error) {
      if (revision !== this.listRevision || isAbort(error)) return;
      this.patch({ listStatus: "error", listError: error });
    }
  }

  private async withOneSessionRefresh<T>(
    request: (accessToken: string) => Promise<T>,
    signal: AbortSignal,
  ): Promise<T> {
    if (this.session.status !== "authenticated") {
      throw new Error("authenticated session is required");
    }

    try {
      return await request(this.session.accessToken);
    } catch (error) {
      if (!isStatus(error, 401) || signal.aborted || (error && typeof error === "object" && "sessionRecoveryAttempted" in error && error.sessionRecoveryAttempted === true)) throw error;
    }

    const refreshed = await this.dependencies.refreshSession();
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    if (refreshed.account.id !== this.session.accountId) {
      throw new Error("refreshed account does not match current account");
    }
    this.session = {
      status: "authenticated",
      accountId: refreshed.account.id,
      accessToken: refreshed.accessToken,
    };
    this.dependencies.acceptAuthentication(refreshed);
    return request(refreshed.accessToken);
  }

  private patch(patch: Partial<PersonalBidFilterControllerState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener(this.state));
  }
}

function isStatus(error: unknown, status: number): boolean {
  return error instanceof BidApiError && error.status === status;
}

function isAbort(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") return true;
  return error instanceof BidApiError &&
    error.cause instanceof DOMException &&
    error.cause.name === "AbortError";
}

function sameSession(
  left: PersonalFilterSession,
  right: PersonalFilterSession,
): boolean {
  if (left.status !== right.status) return false;
  if (left.status !== "authenticated" || right.status !== "authenticated") {
    return true;
  }
  return left.accountId === right.accountId &&
    left.accessToken === right.accessToken;
}
