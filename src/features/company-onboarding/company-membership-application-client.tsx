"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { FigmaToast } from "@/components/ui/figma-page";
import { TextInput } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import { useRouter } from "@/lib/fixture-aware-router";
import type {
  CompanyMembershipApplicationContextResponse,
  CompanyMembershipCompanySummaryResponse,
  CompanyMembershipRequestResponse,
  CompanySearchPageResponse,
  CreateCompanyMembershipRequest,
} from "@/data/company-membership/api-types";
import { normalizeCompanySearchQuery } from "@/data/company-membership/application-form-state";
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
import { CompanySearchEmpty, CompanySearchResults } from "./company-search-results";

const SEARCH_PAGE_SIZE = 5;

type BootState = "LOADING" | "READY" | "ERROR";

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
}: {
  readonly accessToken: string;
}) {
  const router = useRouter();
  const searchSequenceRef = useRef(0);
  const [bootState, setBootState] = useState<BootState>("LOADING");
  const [currentRequest, setCurrentRequest] = useState<CompanyMembershipRequestResponse | null>(null);
  const [queryInput, setQueryInput] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [searchPage, setSearchPage] = useState<CompanySearchPageResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [context, setContext] = useState<CompanyMembershipApplicationContextResponse | null>(null);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [requestAccount, setRequestAccount] = useState<Pick<CompanyMembershipApplicationContextResponse, "accountName" | "googleVerifiedEmail"> | null>(null);
  const [notice, setNotice] = useState("");
  const requestedCompanyId = currentRequest?.company.companyId;
  useEffect(() => {
    if (!requestedCompanyId) return;
    let active = true;
    void getCompanyMembershipApplicationContext(accessToken, requestedCompanyId).then(value => {
      if (active) setRequestAccount({ accountName: value.accountName, googleVerifiedEmail: value.googleVerifiedEmail });
    }).catch(() => { if (active) setRequestAccount(null); });
    return () => { active = false; };
  }, [accessToken, requestedCompanyId]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const loadCurrentRequest = useCallback(async () => {
    setBootState("LOADING");
    try {
      const request = await getMyCompanyMembershipRequest(accessToken);
      setCurrentRequest(request.status === "CANCELED" ? null : request);
      setBootState("READY");
    } catch (caught) {
      if (caught instanceof CompanyMembershipApiError && caught.status === 404) {
        setCurrentRequest(null);
        setBootState("READY");
      } else {
        setBootState("ERROR");
      }
    }
  }, [accessToken]);

  useEffect(() => {
    let active = true;
    void getMyCompanyMembershipRequest(accessToken)
      .then((request) => {
        if (!active) return;
        // The query also returns the latest completed request. A canceled request
        // must not insert an extra status screen when starting another application.
        setCurrentRequest(request.status === "CANCELED" ? null : request);
        setBootState("READY");
      })
      .catch((caught) => {
        if (!active) return;
        if (caught instanceof CompanyMembershipApiError && caught.status === 404) {
          setCurrentRequest(null);
          setBootState("READY");
        } else {
          setBootState("ERROR");
        }
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  async function runSearch(query: string, page: number) {
    const sequence = searchSequenceRef.current + 1;
    searchSequenceRef.current = sequence;
    setSearching(true);
    setSearchError(null);
    setSearchPage(null);
    setSubmittedQuery(query);
    setContext(null);
    try {
      const result = await searchCompanies(accessToken, query, page, SEARCH_PAGE_SIZE);
      if (searchSequenceRef.current !== sequence) return;
      setSearchPage(result);
    } catch (caught) {
      if (searchSequenceRef.current !== sequence) return;
      setSearchError(companyMembershipErrorMessage(caught, "회사를 검색하지 못했어요."));
    } finally {
      if (searchSequenceRef.current === sequence) setSearching(false);
    }
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeCompanySearchQuery(queryInput);
    if (!normalized.valid) {
      setQueryError(
        normalized.reason === "REQUIRED"
          ? "회사명 또는 사업자등록번호를 입력해 주세요."
          : "회사명은 2자 이상, 사업자등록번호는 숫자 10자리로 입력해 주세요.",
      );
      return;
    }
    setQueryError(null);
    void runSearch(normalized.query, 0);
  }

  async function selectCompany(company: CompanyMembershipCompanySummaryResponse) {
    setContextLoading(true);
    setContextError(null);
    setSubmitError(null);
    try {
      setContext(await getCompanyMembershipApplicationContext(accessToken, company.companyId));
    } catch (caught) {
      setContextError(companyMembershipErrorMessage(caught, "소속 신청 정보를 불러오지 못했어요."));
    } finally {
      setContextLoading(false);
    }
  }

  async function submitApplication(command: CreateCompanyMembershipRequest) {
    setSubmitting(true);
    setSubmitError(null);
    try {
      setCurrentRequest(await createCompanyMembershipRequest(accessToken, command));
      setNotice("관리자에게 통합 요청을 보냈어요!");
      setContext(null);
      setSearchPage(null);
    } catch (caught) {
      setSubmitError(companyMembershipErrorMessage(caught, "소속을 신청하지 못했어요."));
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelApplication() {
    if (!currentRequest || cancelling) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await cancelCompanyMembershipRequest(
        accessToken,
        currentRequest.requestId,
        currentRequest.version,
      );
      setCurrentRequest(null);
      setRequestAccount(null);
      if (new URLSearchParams(window.location.search).get("entry") === "my") {
        showToast("성공적으로 통합 요청을 취소했어요!", { duration: 5000 });
        router.replace("/my");
        return;
      }
      setNotice("성공적으로 통합 요청을 취소했어요!");
      setQueryInput("");
      setSubmittedQuery("");
      setSearchPage(null);
    } catch (caught) {
      setCancelError(companyMembershipErrorMessage(caught, "소속 신청을 취소하지 못했어요."));
    } finally {
      setCancelling(false);
    }
  }

  if (bootState === "LOADING") {
    return <CenteredState label="진행 중인 소속 신청을 확인하고 있어요." loading />;
  }
  if (bootState === "ERROR") {
    return (
      <CenteredState label="소속 신청 상태를 불러오지 못했어요.">
        <Button onClick={() => void loadCurrentRequest()} size="lg">다시 확인</Button>
      </CenteredState>
    );
  }
  if (currentRequest) {
    return (
      <><CompanyMembershipRequestStatus
        account={requestAccount}
        cancelling={cancelling}
        error={cancelError}
        onCancel={() => void cancelApplication()}
        onStartAgain={() => setCurrentRequest(null)}
        request={currentRequest}
      />{notice && <FigmaToast>{notice}</FigmaToast>}</>
    );
  }
  if (context) {
    if (context.availability !== "AVAILABLE") {
      return (
        <CenteredState label={availabilityMessage(context.availability)}>
          <Button onClick={() => setContext(null)} size="lg" variant="secondary">
            검색 결과로 돌아가기
          </Button>
        </CenteredState>
      );
    }
    return (
      <CompanyMembershipApplicationForm
        context={context}
        error={submitError}
        onBack={() => {
          setContext(null);
          setSubmitError(null);
        }}
        onSubmit={(command) => void submitApplication(command)}
        submitting={submitting}
      />
    );
  }

  return (
    <div data-membership-screen="search">
      {notice && <FigmaToast>{notice}</FigmaToast>}
      <form className="flex gap-2" onSubmit={submitSearch}>
        <TextInput
          aria-label="회사명 또는 사업자등록번호"
          className="h-12! min-w-0 flex-1 [&_input]:text-base [&_input]:font-medium"
          clearable={false}
          onValueChange={(value) => {
            setQueryInput(value);
            setQueryError(null);
          }}
          placeholder="회사명 또는 사업자등록번호 10자리"
          value={queryInput}
        />
        <Button className="h-12 w-[106px] shrink-0 rounded-xl text-base font-semibold" disabled={searching || !queryInput.trim()} size="lg" type="submit">
          {searching ? "조회 중..." : "조회하기"}
        </Button>
      </form>
      {queryError ? <p className="mt-3 type-body-8 text-danger" role="alert">{queryError}</p> : null}
      {searchError ? (
        <div className="mt-6 rounded-xl bg-danger-surface p-5 text-center">
          <p className="type-body-8 text-danger" role="alert">{searchError}</p>
          {submittedQuery ? (
            <Button className="mt-4" onClick={() => void runSearch(submittedQuery, 0)} size="sm">
              다시 검색
            </Button>
          ) : null}
        </div>
      ) : null}
      {contextLoading ? <CenteredState label="소속 신청 정보를 확인하고 있어요." loading /> : null}
      {contextError ? (
        <div className="mt-6 rounded-xl bg-danger-surface p-5 text-center">
          <p className="type-body-8 text-danger" role="alert">{contextError}</p>
        </div>
      ) : null}
      {!searchError && !contextLoading && searchPage ? (
        <CompanySearchResults
          onPageChange={(page) => void runSearch(submittedQuery, page)}
          onSelect={(company) => void selectCompany(company)}
          page={searchPage}
        />
      ) : null}
      {!searchPage && !searching && !searchError ? (
        <CompanySearchEmpty />
      ) : null}
    </div>
  );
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

function availabilityMessage(
  availability: CompanyMembershipApplicationContextResponse["availability"],
): string {
  return {
    AVAILABLE: "소속을 신청할 수 있어요.",
    GOOGLE_VERIFIED_EMAIL_REQUIRED: "Google 확인 이메일이 필요해요. 다시 로그인해 주세요.",
    ACTIVE_MEMBERSHIP_EXISTS: "이미 소속된 회사가 있어 새 소속을 신청할 수 없어요.",
    PENDING_REQUEST_EXISTS: "이미 승인 대기 중인 소속 신청이 있어요.",
    PENDING_INVITATION_EXISTS: "이 회사에서 보낸 초대가 있어요. 초대 이메일을 확인해 주세요.",
  }[availability] ?? "현재는 소속 신청을 진행할 수 없어요. 잠시 후 다시 확인해 주세요.";
}
