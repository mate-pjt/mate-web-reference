"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { CompanyMembershipApplicationContextResponse } from "@/data/company-membership/api-types";
import type { CompanyMembershipApplicationDraft } from "@/data/company-membership/application-form-state";
import { getCompanyMembershipApplicationContext, searchCompanies } from "@/data/company-membership/client";
import type {
  AccountBusinessConnectionResponse,
  UnverifiedCompanyRegistrationResponse,
  IndustrySearchItemResponse,
} from "@/data/company-onboarding/api-types";
import { resolveBusinessNumberRegistrationView } from "@/data/company-onboarding/business-number-registration-state";
import {
  CompanyOnboardingApiError,
  clearAccountBusinessConnection,
  createAccountBusinessConnection,
  getCurrentAccountBusinessConnection,
  registerUnverifiedCompany,
} from "@/data/company-onboarding/client";
import {
  getBusinessConnectionCreationErrorMessage,
  getBusinessNumberValidationError,
  normalizeBusinessNumber,
  resolveBusinessEnrichmentOutcome,
} from "@/data/company-onboarding/status";
import { BusinessNumberLookup } from "./business-number-lookup";
import { BusinessNumberResult } from "./business-number-result";
import { CompanyMembershipApplicationClient, availabilityMessage } from "./company-membership-application-client";
import { CompanyOnboardingAccess } from "./company-onboarding-access";
import { CompanyRegistrationFlow, type CompanyRegistrationSubmission } from "./company-registration-flow";
import { CompanyRegistrationComplete } from "./company-registration-complete";
import { getManualProfileRegistrationErrorMessage } from "./company-registration-error-message";
import { splitRegistrationManualProfile, type RegistrationManualProfile } from "@/data/company-profile/registration-manual-profile";

type Lookup = { readonly digits: string } & (
  | { state: "input"; connection?: never }
  | { state: "looking" | "missing"; connection?: AccountBusinessConnectionResponse }
  | { state: "found" | "confirm"; connection: AccountBusinessConnectionResponse }
  | { state: "closed"; connection: AccountBusinessConnectionResponse; step?: "summary" }
  | {
      state: "verified";
      context: CompanyMembershipApplicationContextResponse;
      connection?: AccountBusinessConnectionResponse;
      step?: "summary" | "apply";
      draft?: CompanyMembershipApplicationDraft;
    }
  | { state: "error"; connection?: AccountBusinessConnectionResponse; error: string; retry?: "current" | { key: string } }
);

const emptyLookup: Lookup = { state: "input", digits: "" };

function changedConnection(connection: AccountBusinessConnectionResponse): Lookup {
  return {
    state: "error", digits: normalizeBusinessNumber(connection.businessNumber), connection,
    error: "다른 조회가 진행 중이에요. 현재 연결된 번호를 위에서 확인한 뒤 지워 주세요.",
  };
}

function lookupResult(connection: AccountBusinessConnectionResponse, expected?: string): Lookup {
  const digits = normalizeBusinessNumber(connection.businessNumber);
  if (expected && digits !== expected) return changedConnection(connection);
  const outcome = resolveBusinessEnrichmentOutcome(connection);
  if (outcome === "IDENTITY_MISMATCH" || normalizeBusinessNumber(connection.companyProfile.businessNumber) !== digits) {
    return { state: "error", digits, connection, error: "조회한 회사 정보가 입력한 사업자번호와 일치하지 않아요." };
  }
  if (outcome === "CANCELLED") {
    return { state: "error", digits, connection, error: "회사 정보 조회가 취소됐어요." };
  }
  if (outcome === "POLLING") return { state: "looking", digits, connection };
  if (connection.businessStatus === "CLOSED") return { state: "closed", digits, connection };
  if (connection.companyProfile.companyName?.trim()) return { state: "found", digits, connection };
  const failed = connection.enrichmentRun.steps.some(({ type, status }) =>
    type.startsWith("NARA_") && status === "PERMANENT_FAILURE");
  if (failed) {
    return { state: "error", digits, connection, error: "나라장터에서 회사 정보를 불러오지 못했어요." };
  }
  return { state: "missing", digits, connection };
}

// 같은 번호의 기존 회사가 모두 인증된 회사는 아니다. 검색과 신청 정보에서 회사 식별자와 신청 가능 여부를 검증한다.
async function findVerifiedCompany(accessToken: string, digits: string): Promise<Extract<Lookup, { state: "verified" | "error" }>> {
  const unavailable = "해당 사업자번호로 소속 신청이 가능한 인증 회사를 찾지 못했어요.";
  try {
    const page = await searchCompanies(accessToken, digits, 0, 5);
    const matched = page.content.find(company =>
      company.verificationStatus === "VERIFIED" && normalizeBusinessNumber(company.businessNumber) === digits);
    if (!matched) return { state: "error", digits, error: unavailable };

    const context = await getCompanyMembershipApplicationContext(accessToken, matched.companyId);
    const { company, availability } = context;
    if (company.companyId !== matched.companyId || company.verificationStatus !== "VERIFIED" ||
        normalizeBusinessNumber(company.businessNumber) !== digits) {
      return { state: "error", digits, error: unavailable };
    }
    if (availability !== "AVAILABLE") return { state: "error", digits, error: availabilityMessage(availability) };
    return { state: "verified", digits, context };
  } catch {
    return { state: "error", digits, error: "기존 회사의 소속 신청 정보를 확인하지 못했어요. 잠시 후 다시 조회해 주세요." };
  }
}

export function BusinessNumberRegistrationAccess() {
  return (
    <CompanyOnboardingAccess>
      {({ accessToken, accountId, refreshAuthentication }) => (
        <BusinessNumberRegistrationClient
          accessToken={accessToken}
          refreshAuthentication={refreshAuthentication}
          key={accountId}
        />
      )}
    </CompanyOnboardingAccess>
  );
}

export function BusinessNumberRegistrationClient({
  accessToken,
  refreshAuthentication,
}: {
  readonly accessToken: string;
  readonly refreshAuthentication: () => Promise<unknown>;
}) {
  const registrationAttemptRef = useRef<{ readonly key: string; readonly payload: string } | null>(null);
  const [lookup, setLookup] = useState<Lookup>(emptyLookup);
  const { state, digits, connection } = lookup;
  const [restore, setRestore] = useState<"loading" | "failed" | "ready">("loading");
  const [busy, setBusy] = useState(false);
  const mutating = useRef(false);
  const [manualPerformance, setManualPerformance] = useState<RegistrationManualProfile | null>(null);
  const [selectedPrimaryIndustry, setSelectedPrimaryIndustry] = useState<IndustrySearchItemResponse | null>(null);
  const [registrationError, setRegistrationError] = useState<string | null>(null);
  const [registrationResult, setRegistrationResult] = useState<UnverifiedCompanyRegistrationResponse | null>(null);
  const [registering, setRegistering] = useState(false);

  const view = resolveBusinessNumberRegistrationView({
    hasConnection: Boolean(connection),
    loadingCurrent: restore === "loading",
    restoreFailed: restore === "failed",
  });

  // 계정이 바뀌면 상위 key로 다시 마운트한다. 같은 계정의 토큰 갱신은 진행 중인 조회를 덮어쓰지 않는다.
  const readCurrent = useEffectEvent(() => getCurrentAccountBusinessConnection(accessToken));
  useEffect(() => {
    if (busy || (restore !== "loading" && state !== "looking")) return;
    let active = true;
    async function read() {
      try {
        const next = await readCurrent();
        if (!active) return;
        setLookup(lookupResult(next, digits));
        setRestore("ready");
      } catch (caught) {
        if (!active) return;
        const absent = caught instanceof CompanyOnboardingApiError && caught.status === 404;
        if (restore === "loading") {
          setRestore(absent ? "ready" : "failed");
        } else if (absent) {
          setLookup({ state: "error", digits, error: "진행 중인 조회가 없어요. 다시 조회해 주세요.", retry: { key: crypto.randomUUID() } });
        } else {
          setLookup({ state: "error", digits, connection, error: "회사 정보 진행 상태를 불러오지 못했어요.", retry: "current" });
        }
      }
    }
    const timer = connection ? window.setTimeout(read, 1_000) : undefined;
    if (!connection) void read();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [busy, connection, digits, state, restore]);

  async function createConnection(number: string, key: string = crypto.randomUUID()) {
    if (mutating.current) return;
    mutating.current = true;
    setBusy(true);
    setLookup({ state: "looking", digits: number });
    try {
      const next = await createAccountBusinessConnection(accessToken, key, number);
      setLookup(lookupResult(next, number));
    } catch (caught) {
      const { status, code } = caught instanceof CompanyOnboardingApiError ? caught : {};
      if (status === 400) {
        setLookup({ state: "missing", digits: number });
      } else if (status === 409 && code === "COMPANY_ALREADY_VERIFIED") {
        setLookup(await findVerifiedCompany(accessToken, number));
      } else if (status === 409 && code !== "ACCOUNT_BUSINESS_CONNECTION_CONFLICT") {
        const error = code === "ACCOUNT_ALREADY_HAS_COMPANY"
          ? "이미 회사에 소속된 계정이에요. 마이페이지에서 소속 회사를 확인해 주세요."
          : "조회 요청이 충돌했어요. 번호를 다시 입력해 주세요.";
        setLookup({ state: "error", digits: number, error });
      } else {
        setLookup({
          state: "error", digits: number, error: getBusinessConnectionCreationErrorMessage(status),
          retry: status === 409 ? "current" : { key },
        });
      }
    } finally {
      mutating.current = false;
      setBusy(false);
    }
  }

  function changeNumber(next: string) {
    if (mutating.current || connection || next === digits) return;
    if (next.length !== 10) {
      setLookup({ state: "input", digits: next });
    } else if (getBusinessNumberValidationError(next)) {
      setLookup({ state: "missing", digits: next });
    } else {
      void createConnection(next);
    }
  }

  async function clearAndReset(retryLookup = false) {
    if (mutating.current) return;
    if (connection) {
      mutating.current = true;
      setBusy(true);
      try {
        if (retryLookup) setLookup({ state: "looking", digits, connection });
        await clearAccountBusinessConnection(accessToken, connection.connectionId);
      } catch (caught) {
        const failure: Lookup = { state: "error", digits, connection, error: "기존 사업자번호 조회를 정리하지 못했어요. 잠시 후 다시 삭제해 주세요." };
        const { status, code } = caught instanceof CompanyOnboardingApiError ? caught : {};
        const conflict = status === 409 && code === "ACCOUNT_BUSINESS_CONNECTION_CONFLICT";
        if (status !== 404 && !conflict) {
          setLookup(failure);
          return;
        }
        // 충돌했거나 삭제 경로가 없는 경우 현재 연결만 확인한다. 변경된 연결은 자동으로 지우지 않는다.
        try {
          const current = await getCurrentAccountBusinessConnection(accessToken);
          const changed = current.connectionId !== connection.connectionId || normalizeBusinessNumber(current.businessNumber) !== digits;
          setLookup(changed ? changedConnection(current) : failure);
          return;
        } catch (readError) {
          const absent = readError instanceof CompanyOnboardingApiError && readError.status === 404
            && readError.code === "ACCOUNT_BUSINESS_CONNECTION_NOT_FOUND";
          if (!absent) {
            setLookup({ ...failure, error: "현재 연결 상태를 확인하지 못했어요.", retry: "current" });
            return;
          }
        }
      } finally {
        mutating.current = false;
        setBusy(false);
      }
    }
    if (retryLookup) void createConnection(digits);
    else setLookup(emptyLookup);
    setSelectedPrimaryIndustry(null);
    setRegistrationError(null);
    setManualPerformance(null);
    registrationAttemptRef.current = null;
  }

  async function registerCompany(selection: CompanyRegistrationSubmission) {
    if (!connection || registering) return;
    const draft = selection.manualPerformance ? { ...selection.manualPerformance, resolvedIndustry: selection.manualPerformance.resolvedIndustry ?? (connection.primaryIndustry?.code === selection.manualPerformance.primaryIndustryCode ? connection.primaryIndustry : null) } : null;
    // 조회가 비어 직접 입력한 값은 등록 요청에 함께 보내 회사와 한 번에 저장한다. 조회 값을 고친 것만 등록 뒤 따로 저장한다.
    const { manualProfile, afterRegistration } = splitRegistrationManualProfile(draft, connection.companyProfile);
    const request = { connectionId: connection.connectionId, preferredBidNoticeAmountRange: selection.preferredBidNoticeAmountRange, representative: selection.representative, ...(selection.positionName ? { positionName: selection.positionName } : {}), ...(manualProfile ? { manualProfile } : {}) };
    setManualPerformance(afterRegistration);
    const payload = JSON.stringify(request);
    const previousAttempt = registrationAttemptRef.current;
    const idempotencyKey = previousAttempt?.payload === payload
      ? previousAttempt.key
      : crypto.randomUUID();
    registrationAttemptRef.current = { key: idempotencyKey, payload };
    setRegistering(true);
    setRegistrationError(null);
    try {
      const result = await registerUnverifiedCompany(
        accessToken,
        idempotencyKey,
        request,
      );
      setRegistrationResult(result);
      try {
        await refreshAuthentication();
      } catch {
        // 인증을 다시 시도할 수 있도록 등록 결과와 직접 입력한 값을 유지한다.
      }
    } catch (caught) {
      if (caught instanceof CompanyOnboardingApiError && caught.status === 409) {
        if (caught.code === "COMPANY_REGISTRATION_BUSINESS_CLOSED") {
          setLookup({ state: "closed", digits, connection });
          return;
        }
        if (caught.code === "COMPANY_ALREADY_EXISTS") {
          const existing = await findVerifiedCompany(accessToken, digits);
          if (existing.state === "verified") setLookup({ ...existing, connection });
          else setRegistrationError(existing.error);
          return;
        }
      }
      setRegistrationError(registrationErrorMessage(caught));
    } finally {
      setRegistering(false);
    }
  }

  if (view === "LOADING_CURRENT") {
    return <CenteredMessage loading title="진행 중인 회사 정보 조회를 확인하고 있어요" />;
  }

  if (view === "RESTORE_ERROR") {
    return (
      <CenteredMessage title="회사 정보 조회 상태를 불러오지 못했어요">
        <p className="mb-5 type-body-8 text-grayscale-600">진행 중인 회사 정보 조회를 불러오지 못했어요.</p>
        <Button onClick={() => setRestore("loading")} size="lg">다시 확인</Button>
      </CenteredMessage>
    );
  }

  if (state === "verified" && lookup.step === "apply") {
    return <CompanyMembershipApplicationClient
      accessToken={accessToken}
      initialApplication={{
        context: lookup.context,
        draft: lookup.draft,
        onBack: draft => setLookup({ ...lookup, step: undefined, draft }),
      }}
    />;
  }

  if ((state === "closed" || state === "verified") && lookup.step !== "summary") {
    return <BusinessNumberResult
      result={state === "closed" ? lookup : { state, company: lookup.context.company }}
      busy={busy}
      onBack={() => setLookup({ ...lookup, step: "summary" })}
      onAction={() => {
        if (state === "closed") void clearAndReset();
        else setLookup({ ...lookup, step: "apply" });
      }}
    />;
  }

  if (state === "confirm") {
    if (registrationResult) {
      return (
        <CompanyRegistrationComplete companyId={registrationResult.companyId} companyName={connection.companyProfile.companyName} draft={manualPerformance} sessionRefreshing={registering} />
      );
    }

    const performanceFailed = connection.companyProfile.capability.amountKrw === null &&
      connection.enrichmentRun.steps.some(({ type, status }) =>
        (type === "G2B_CAPABILITY_REPORT" || type === "PUBLIC_PROCUREMENT_CONSTRUCTION_PERFORMANCE") &&
        status === "PERMANENT_FAILURE");
    return (
      <CompanyRegistrationFlow
        fromBusinessNumber
        initialResolvedIndustry={connection.primaryIndustry}
        alternativeHref="/auth/company/register/document"
        alternativeLabel="사업자등록증명으로 등록"
        description={resolveBusinessEnrichmentOutcome(connection) === "PARTIAL"
          ? "일부 공개 정보를 확인하지 못했습니다. 사업자등록증명 인증 전까지 미인증 회사로 표시됩니다."
          : "사업자번호를 기반으로 불러온 정보입니다. 사업자등록증명 인증 전까지 미인증 회사로 표시됩니다."}
        error={registrationError}
        onRestart={() => setLookup({ state: "found", digits, connection })}
        onRetryPerformance={performanceFailed ? () => void clearAndReset(true) : undefined}
        onSubmit={(selection) => void registerCompany(selection)}
        primaryIndustrySelection={{ accessToken, selected: selectedPrimaryIndustry, onSelect: setSelectedPrimaryIndustry }}
        profile={connection.companyProfile}
        restartLabel="다른 번호 입력"
        submitting={registering}
      />
    );
  }

  const retry = state === "error" ? lookup.retry : undefined;
  const summary = state === "closed" || state === "verified";
  const profile = state === "verified"
    ? { ...lookup.context.company, representativeName: lookup.context.company.maskedRepresentativeName }
    : state === "found" || state === "closed" || state === "missing" ? connection?.companyProfile ?? null : null;
  return (
    <BusinessNumberLookup
      digits={digits}
      state={summary ? "found" : state}
      profile={profile}
      error={state === "error" ? lookup.error : null}
      busy={busy}
      onChange={changeNumber}
      onClear={() => void clearAndReset()}
      onRetry={retry && (() => {
        if (mutating.current) return;
        if (retry === "current") setLookup({ state: "looking", digits, connection });
        else void createConnection(digits, retry.key);
      })}
      onNext={() => {
        if (mutating.current) return;
        if (summary) setLookup({ ...lookup, step: undefined });
        else if (state === "found") setLookup({ state: "confirm", digits, connection });
      }}
    />
  );
}

function registrationErrorMessage(caught: unknown): string {
  if (!(caught instanceof CompanyOnboardingApiError)) {
    return "회사를 등록하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  const manualMessage = getManualProfileRegistrationErrorMessage(caught);
  if (manualMessage) return manualMessage;
  if (caught.status === 409) {
    return "같은 사업자번호의 회사가 이미 있거나 가입 상태가 변경됐어요. 회사 찾기에서 확인해 주세요.";
  }
  if (caught.status === 422) {
    return "회사 정보가 아직 등록 가능한 상태가 아니에요. 조회 결과를 다시 확인해 주세요.";
  }
  return "회사를 등록하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

function CenteredMessage({
  children,
  loading = false,
  title,
}: {
  readonly children?: React.ReactNode;
  readonly loading?: boolean;
  readonly title: string;
}) {
  return (
    <div className="py-12 text-center">
      {loading ? <span aria-hidden className="mx-auto mb-6 block size-10 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" /> : null}
      <h2 data-onboarding-step-title className="type-heading-7 text-grayscale-900">{title}</h2>
      {children ? <div className="mt-6">{children}</div> : null}
    </div>
  );
}
