"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { useRouter } from "@/lib/fixture-aware-router";
import type {
  CompanyMembershipApplicationContextResponse,
  CompanyMembershipRequestResponse,
  CreateCompanyMembershipRequest,
} from "@/data/company-membership/api-types";
import { normalizeCompanySearchQuery, type CompanyMembershipApplicationDraft as Draft } from "@/data/company-membership/application-form-state";
import {
  CompanyMembershipApiError,
  cancelCompanyMembershipRequest,
  createCompanyMembershipRequest,
  getCompanyMembershipApplicationContext,
  getMyCompanyMembershipRequest,
  searchCompanies,
} from "@/data/company-membership/client";

import { CompanyMembershipApplicationForm } from "./company-membership-application-form";
import { CompanyMembershipRequestStatus } from "./company-membership-request-status";
import { CompanyOnboardingAccess } from "./company-onboarding-access";
import { CompanyMembershipSearch, type Search } from "./company-membership-search";

const SEARCH_PAGE_SIZE = 5;

type Screen =
  | { step: "loading" }
  | { step: "error" }
  | { step: "search"; selection: Draft | null }
  | { step: "apply"; context: CompanyMembershipApplicationContextResponse; draft: Draft }
  | { step: "status"; accessToken: string; request: CompanyMembershipRequestResponse; account: Pick<CompanyMembershipApplicationContextResponse, "accountName" | "googleVerifiedEmail"> | null };

export function CompanyMembershipApplicationAccess() {
  return (
    <CompanyOnboardingAccess>
      {({ accessToken, accountId }) => (
        <CompanyMembershipApplicationClient accessToken={accessToken} key={accountId} />
      )}
    </CompanyOnboardingAccess>
  );
}

export function CompanyMembershipApplicationClient({
  accessToken,
  initialApplication,
}: {
  readonly accessToken: string;
  readonly initialApplication?: {
    readonly context: CompanyMembershipApplicationContextResponse;
    readonly draft?: Draft;
    readonly onBusyChange?: (busy: boolean) => void;
    readonly onBack: (draft: Draft) => void;
    readonly replaceWithStatus?: boolean;
  };
}) {
  const router = useRouter();
  const params = useSearchParams();
  const my = params.get("entry") === "my";
  const dismissedRequest = params.get("dismissedRequest");
  const [screen, setScreen] = useState<Screen>(() => {
    if (!initialApplication) return { step: "loading" };
    const { context, draft } = initialApplication;
    const { companyId } = context.company;
    return { step: "apply", context, draft: draft?.companyId === companyId ? draft : emptyDraft(companyId) };
  });
  const [queryInput, setQueryInput] = useState("");
  const [search, setSearch] = useState<Search>({ state: "idle" });
  const searchSequenceRef = useRef(0);
  const actionRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingRequestId = screen.step === "status" && screen.request.status === "PENDING"
    ? screen.request.requestId : null;
  const restoring = screen.step === "loading" ||
    (screen.step === "status" && pendingRequestId !== null && screen.accessToken !== accessToken && !busy);

  useEffect(() => {
    if (!restoring) return;
    let active = true;
    async function restore() {
      try {
        const request = await getMyCompanyMembershipRequest(accessToken);
        if (!active) return;
        if (request.status !== "PENDING" || request.requestId !== pendingRequestId) setError(null);
        // 다른 회사 찾기에서 이미 확인한 승인·거절 결과만 건너뛴다. 새 신청은 서버 상태대로 복원한다.
        const decided = request.status === "REJECTED" || request.status === "APPROVED";
        if (request.status === "CANCELED" || (decided && dismissedRequest === String(request.requestId))) {
          setScreen({ step: "search", selection: null });
          return;
        }
        // 재진입할 때 본인 신청 응답에 없는 신청자 이름과 이메일을 보충한다.
        const account = await getCompanyMembershipApplicationContext(accessToken, request.company.companyId).catch(() => null);
        if (active) setScreen({ step: "status", accessToken, request, account });
      } catch (caught) {
        if (!active) return;
        setError(null);
        setScreen(caught instanceof CompanyMembershipApiError && caught.status === 404
          ? { step: "search", selection: null }
          : { step: "error" });
      }
    }
    void restore();
    return () => { active = false; };
  }, [accessToken, dismissedRequest, pendingRequestId, restoring]);

  const runSearch = useCallback(async (query: string, page: number) => {
    const sequence = ++searchSequenceRef.current;
    setScreen({ step: "search", selection: null });
    setError(null);
    setSearch({ state: "loading", query });
    try {
      const result = await searchCompanies(accessToken, query, page, SEARCH_PAGE_SIZE);
      if (searchSequenceRef.current === sequence) setSearch({ state: "ready", query, page: result });
    } catch (caught) {
      if (searchSequenceRef.current === sequence) {
        setSearch({ state: "failed", query, page, error: companyMembershipErrorMessage(caught, "회사를 검색하지 못했어요.") });
      }
    }
  }, [accessToken]);

  useEffect(() => {
    if (search.state !== "waiting") return;
    const timer = setTimeout(() => void runSearch(search.query, 0), 300);
    return () => clearTimeout(timer);
  }, [search, runSearch]);

  function editQuery(value: string) {
    ++searchSequenceRef.current;
    const normalized = normalizeCompanySearchQuery(value);
    setQueryInput(value);
    setScreen({ step: "search", selection: null });
    setSearch(normalized.valid ? { state: "waiting", query: normalized.query } : { state: "idle" });
    setError(null);
  }

  async function perform(action: () => Promise<void>, fallback: string) {
    if (actionRef.current) return;
    actionRef.current = true;
    setBusy(true);
    initialApplication?.onBusyChange?.(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(companyMembershipErrorMessage(caught, fallback));
    } finally {
      actionRef.current = false;
      setBusy(false);
      initialApplication?.onBusyChange?.(false);
    }
  }

  function confirmCompany(draft: Draft) {
    void perform(async () => {
      const context = await getCompanyMembershipApplicationContext(accessToken, draft.companyId);
      const position = draft.position;
      const removed = position.kind === "EXISTING" && !context.positions.some(item => item.positionId === position.positionId);
      setScreen({ step: "apply", context, draft: removed ? { ...draft, position: { kind: "NONE" } } : draft });
    }, "소속 신청 정보를 불러오지 못했어요.");
  }

  function submitApplication(command: CreateCompanyMembershipRequest) {
    if (screen.step !== "apply") return;
    void perform(async () => {
      const request = await createCompanyMembershipRequest(accessToken, command);
      setScreen({ step: "status", accessToken, request, account: screen.context });
      if (my) showToast("관리자에게 소속 신청을 보냈어요!", { duration: 5000 });
      if (initialApplication?.replaceWithStatus) router.replace(my ? "/auth/company/find?entry=my" : "/auth/company/find");
    }, "소속을 신청하지 못했어요.");
  }

  function cancelApplication() {
    if (screen.step !== "status" || screen.request.status !== "PENDING") return;
    void perform(async () => {
      await cancelCompanyMembershipRequest(accessToken, screen.request.requestId, screen.request.version);
      showToast("성공적으로  소속 신청을 취소했어요!", { duration: 5000 });
      editQuery("");
      if (my) router.replace("/my");
      else if (initialApplication) router.replace("/auth/company/find");
    }, "소속 신청을 취소하지 못했어요.");
  }

  if (restoring) {
    return <CenteredState label="진행 중인 소속 신청을 확인하고 있어요." loading />;
  }
  if (screen.step === "error") {
    return <CenteredState label="소속 신청 상태를 불러오지 못했어요.">
      <Button onClick={() => setScreen({ step: "loading" })} size="lg">다시 확인</Button>
    </CenteredState>;
  }
  if (screen.step === "status") {
    return <CompanyMembershipRequestStatus account={screen.account} cancelling={busy} error={error} my={my}
      onCancel={cancelApplication} onStartAgain={() => initialApplication
        ? router.replace(`/auth/company/find?${my ? "entry=my&" : ""}dismissedRequest=${screen.request.requestId}`)
        : editQuery("")} request={screen.request} />;
  }
  if (screen.step === "apply") {
    const { context, draft } = screen;
    function back(selection: Draft) {
      if (initialApplication) return initialApplication.onBack(selection);
      setError(null);
      setScreen({ step: "search", selection });
    }
    if (context.availability !== "AVAILABLE") {
      return <CenteredState label={availabilityMessage(context.availability)}>
        <Button onClick={() => back(draft)} size="lg" variant="secondary">검색 결과로 돌아가기</Button>
      </CenteredState>;
    }
    return <CompanyMembershipApplicationForm context={context} initialDraft={draft} my={my}
      error={error} onBack={back} onSubmit={submitApplication} submitting={busy} />;
  }
  const { selection } = screen;
  return <CompanyMembershipSearch busy={busy} error={error} my={my} queryInput={queryInput}
    search={search} selection={selection} editQuery={editQuery} runSearch={runSearch}
    confirmCompany={confirmCompany} onSelect={companyId => {
      setError(null);
      if (companyId !== selection?.companyId) setScreen({ step: "search", selection: emptyDraft(companyId) });
    }} />;
}

function CenteredState({
  children,
  label,
  loading = false,
}: {
  readonly children?: React.ReactNode;
  readonly label: string;
  readonly loading?: boolean;
}) {
  return (
    <div className="rounded-xl bg-grayscale-50 px-6 py-10 text-center">
      {loading ? (
        <span aria-hidden className="mx-auto mb-4 block size-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" />
      ) : null}
      <p className="type-body-8 text-grayscale-600">{label}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  );
}

function companyMembershipErrorMessage(caught: unknown, fallback: string): string {
  if (!(caught instanceof CompanyMembershipApiError)) return `${fallback} 잠시 후 다시 시도해 주세요.`;
  return caught.message || fallback;
}

function emptyDraft(companyId: number): Draft {
  return { companyId, representative: null, position: { kind: "NONE" }, message: "" };
}

export function availabilityMessage(
  availability: CompanyMembershipApplicationContextResponse["availability"],
): string {
  return {
    AVAILABLE: "소속을 신청할 수 있어요.",
    GOOGLE_VERIFIED_EMAIL_REQUIRED: "Google 또는 네이버 계정의 이메일이 필요해요. 다시 로그인해 주세요.",
    ACTIVE_MEMBERSHIP_EXISTS: "이미 소속된 회사가 있어 새 소속을 신청할 수 없어요.",
    PENDING_REQUEST_EXISTS: "이미 승인 대기 중인 소속 신청이 있어요.",
    PENDING_INVITATION_EXISTS: "이 회사에서 보낸 초대가 있어요. 초대 이메일을 확인해 주세요.",
  }[availability] ?? "현재는 소속 신청을 진행할 수 없어요. 잠시 후 다시 확인해 주세요.";
}
