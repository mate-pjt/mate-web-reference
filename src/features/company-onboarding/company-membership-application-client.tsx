"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/input";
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
import { CompanySearchResults } from "./company-search-results";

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

  const loadCurrentRequest = useCallback(async () => {
    setBootState("LOADING");
    try {
      setCurrentRequest(await getMyCompanyMembershipRequest(accessToken));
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
        setCurrentRequest(request);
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
      <CompanyMembershipRequestStatus
        cancelling={cancelling}
        error={cancelError}
        onCancel={() => void cancelApplication()}
        onStartAgain={() => setCurrentRequest(null)}
        request={currentRequest}
      />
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
    <div>
      <form className="flex gap-3" onSubmit={submitSearch}>
        <SearchInput
          aria-label="회사명 또는 사업자등록번호"
          className="h-12 flex-1"
          onValueChange={(value) => {
            setQueryInput(value);
            setQueryError(null);
          }}
          placeholder="회사명 또는 사업자등록번호"
          value={queryInput}
          variant="default"
        />
        <Button disabled={searching} size="lg" type="submit">
          {searching ? "검색 중..." : "검색"}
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
        <div className="mt-8 rounded-2xl bg-grayscale-50 p-6 text-center">
          <p className="type-body-2 text-grayscale-800">찾는 회사가 아직 Mate에 없나요?</p>
          <p className="mt-2 type-body-8 text-grayscale-600">직접 신규 회사 등록을 시작할 수 있어요.</p>
          <ButtonLink className="mt-5" href="/auth/company/register" size="lg">
            회사 등록하기
          </ButtonLink>
        </div>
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
  }[availability];
}
