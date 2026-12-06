"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import type {
  AccountBusinessConnectionResponse,
  UnverifiedCompanyRegistrationResponse,
  IndustrySearchItemResponse,
} from "@/data/company-onboarding/api-types";
import { resolveBusinessNumberRegistrationView } from "@/data/company-onboarding/business-number-registration-state";
import {
  CompanyOnboardingApiError,
  clearCurrentAccountBusinessConnection,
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
import { CompanyOnboardingAccess } from "./company-onboarding-access";
import { CompanyRegistrationFlow, type CompanyRegistrationSubmission } from "./company-registration-flow";
import { CompanyRegistrationComplete } from "./company-registration-complete";
import { getManualProfileRegistrationErrorMessage } from "./company-registration-error-message";
import { splitRegistrationManualProfile, type RegistrationManualProfile } from "@/data/company-profile/registration-manual-profile";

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
  const [businessNumber, setBusinessNumber] = useState("");
  const [connection, setConnection] = useState<AccountBusinessConnectionResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingCurrent, setLoadingCurrent] = useState(true);
  const [pollingPaused, setPollingPaused] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [manualPerformance, setManualPerformance] = useState<RegistrationManualProfile | null>(null);
  const [selectedPrimaryIndustry, setSelectedPrimaryIndustry] = useState<IndustrySearchItemResponse | null>(null);
  const [registrationError, setRegistrationError] = useState<string | null>(null);
  const [registrationResult, setRegistrationResult] = useState<UnverifiedCompanyRegistrationResponse | null>(null);
  const [registering, setRegistering] = useState(false);

  const run = connection?.enrichmentRun;
  const outcome = connection ? resolveBusinessEnrichmentOutcome(connection) : null;
  const polling = outcome === "POLLING" && !pollingPaused;
  const view = resolveBusinessNumberRegistrationView({
    hasConnection: connection !== null,
    loadingCurrent,
    restoreFailed: restoreError !== null,
  });

  const restoreCurrent = useCallback(async () => {
    setLoadingCurrent(true);
    setRestoreError(null);
    try {
      setConnection(await getCurrentAccountBusinessConnection(accessToken));
      setPollingPaused(false);
    } catch (caught) {
      if (caught instanceof CompanyOnboardingApiError && caught.status === 404) {
        setConnection(null);
      } else {
        setRestoreError("진행 중인 회사 정보 조회를 불러오지 못했어요.");
      }
    } finally {
      setLoadingCurrent(false);
    }
  }, [accessToken]);

  useEffect(() => {
    let active = true;
    void getCurrentAccountBusinessConnection(accessToken)
      .then((next) => {
        if (!active) return;
        setConnection(next);
        setPollingPaused(false);
        setRestoreError(null);
      })
      .catch((caught) => {
        if (!active) return;
        if (caught instanceof CompanyOnboardingApiError && caught.status === 404) {
          setConnection(null);
        } else {
          setRestoreError("진행 중인 회사 정보 조회를 불러오지 못했어요.");
        }
      })
      .finally(() => {
        if (active) setLoadingCurrent(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  useEffect(() => {
    if (!polling) return;
    const timer = window.setTimeout(() => {
      void getCurrentAccountBusinessConnection(accessToken)
        .then((next) => {
          setConnection(next);
          setConnectionError(null);
        })
        .catch(() => {
          setPollingPaused(true);
          setConnectionError("회사 정보 진행 상태를 불러오지 못했어요.");
        });
    }, 1_000);
    return () => window.clearTimeout(timer);
  }, [accessToken, connection, polling]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeBusinessNumber(businessNumber);
    const validationError = getBusinessNumberValidationError(normalized);
    if (validationError === "FORMAT") {
      setFormError("사업자등록번호 10자리를 입력해 주세요.");
      return;
    }
    if (validationError === "CHECKSUM") {
      setFormError("유효하지 않은 사업자등록번호입니다. 번호를 다시 확인해 주세요.");
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      setConnection(
        await createAccountBusinessConnection(accessToken, crypto.randomUUID(), normalized),
      );
      setSelectedPrimaryIndustry(null);
      setPollingPaused(false);
    } catch (caught) {
      setFormError(
        getBusinessConnectionCreationErrorMessage(
          caught instanceof CompanyOnboardingApiError ? caught.status : undefined,
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function retryPolling() {
    setConnectionError(null);
    try {
      setConnection(await getCurrentAccountBusinessConnection(accessToken));
      setPollingPaused(false);
    } catch {
      setConnectionError("회사 정보 진행 상태를 아직 불러오지 못했어요.");
      setPollingPaused(true);
    }
  }

  async function clearAndReset() {
    setSubmitting(true);
    setConnectionError(null);
    try {
      await clearCurrentAccountBusinessConnection(accessToken);
      setConnection(null);
      setBusinessNumber("");
      setRegistrationError(null);
      setRegistrationResult(null);
      setSelectedPrimaryIndustry(null);
      setPollingPaused(false);
    } catch (caught) {
      if (caught instanceof CompanyOnboardingApiError && caught.status === 404) {
        setConnection(null);
        setSelectedPrimaryIndustry(null);
        setPollingPaused(false);
      } else {
        setConnectionError("기존 사업자번호 조회를 정리하지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    } finally {
      setSubmitting(false);
    }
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
        // Keep the completed registration and its manual draft for session retry.
      }
    } catch (caught) {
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
        <p className="mb-5 type-body-8 text-grayscale-600">{restoreError}</p>
        <Button onClick={() => void restoreCurrent()} size="lg">다시 확인</Button>
      </CenteredMessage>
    );
  }

  if (connection) {
    if (registrationResult) {
      return (
        <CompanyRegistrationComplete companyId={registrationResult.companyId} companyName={connection.companyProfile.companyName} draft={manualPerformance} sessionRefreshing={registering} />
      );
    }

    if (outcome === "POLLING" && pollingPaused) {
      return (
        <CenteredMessage title={connectionError ?? "회사 정보 진행 상태를 불러오지 못했어요"}>
          <div className="flex justify-center gap-3">
            <Button onClick={() => void retryPolling()} size="lg">상태 다시 확인</Button>
            <Button onClick={() => void clearAndReset()} size="lg" variant="secondary">다른 번호 입력</Button>
          </div>
        </CenteredMessage>
      );
    }

    if (polling) {
      return (
        <div className="py-12 text-center">
          <span aria-hidden className="mx-auto mb-6 block size-10 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" />
          <h2 className="type-heading-7 text-grayscale-900">회사 정보를 불러오고 있어요</h2>
          <p className="mt-3 type-body-8 text-grayscale-600">
            {run?.completedSteps ?? 0}/{run?.totalSteps ?? 3}개 정보 출처 확인 완료
          </p>
          <div className="mx-auto mt-6 max-w-md space-y-2 text-left">
            {run?.steps.map((step) => (
              <div className="flex justify-between rounded-lg bg-grayscale-50 px-4 py-3 type-body-8" key={step.type}>
                <span className="text-grayscale-700">{stepLabel(step.type)}</span>
                <span className="text-grayscale-600">{stepStatusLabel(step.status)}</span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (outcome === "CANCELLED" || outcome === "IDENTITY_MISMATCH") {
      const message = outcome === "IDENTITY_MISMATCH"
        ? "조회한 회사 정보가 입력한 사업자번호와 일치하지 않아요."
        : "회사 정보 조회가 취소됐어요.";
      return (
        <CenteredMessage title={message}>
          <Button onClick={() => void clearAndReset()} size="lg">다른 번호로 다시 조회</Button>
        </CenteredMessage>
      );
    }

    return (
      <CompanyRegistrationFlow
        initialResolvedIndustry={connection.primaryIndustry}
        alternativeHref="/auth/company/register/document"
        alternativeLabel="사업자등록증명으로 등록"
        description={outcome === "PARTIAL"
          ? "일부 공개 정보를 확인하지 못했습니다. 사업자등록증명 인증 전까지 미인증 회사로 표시됩니다."
          : "사업자번호를 기반으로 불러온 정보입니다. 사업자등록증명 인증 전까지 미인증 회사로 표시됩니다."}
        error={registrationError}
        onRestart={() => void clearAndReset()}
        onSubmit={(selection) => void registerCompany(selection)}
        primaryIndustrySelection={{ accessToken, selected: selectedPrimaryIndustry, onSelect: setSelectedPrimaryIndustry }}
        profile={connection.companyProfile}
        restartLabel="다른 번호 입력"
        submitting={registering}
      />
    );
  }

  return (
    <form onSubmit={submit}>
      <div className="flex items-start gap-2">
        <TextInput
          aria-label="사업자등록번호"
          autoComplete="off"
          className="!w-auto min-w-0 flex-1"
          clearable={false}
          inputMode="numeric"
          maxLength={12}
          onValueChange={(value) => {
            const digits = normalizeBusinessNumber(value).slice(0, 10);
            setBusinessNumber(digits.length > 5 ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}` : digits.length > 3 ? `${digits.slice(0, 3)}-${digits.slice(3)}` : digits);
            setFormError(null);
          }}
          placeholder="사업자등록번호를 10자리를 입력해주세요."
          status={formError ? "error" : "default"}
          value={businessNumber}
        />
        <Button className="h-12 min-w-[106px] shrink-0" disabled={submitting || !businessNumber} type="submit">
          {submitting ? "조회 중..." : "조회하기"}
        </Button>
      </div>
      {formError ? <p className="mt-3 type-body-8 text-danger" role="alert">{formError}</p> : null}
      <div className="mt-4 rounded-2xl bg-grayscale-50 p-6 text-sm font-medium leading-5 text-grayscale-600">
        <p>예시 사업자등록번호:</p>
        <p className="mt-2 inline-block rounded-lg border border-grayscale-200 bg-white px-3 py-[5px] text-grayscale-700">123-45-67890</p>
      </div>
    </form>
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

function stepLabel(type: string): string {
  const labels: Readonly<Record<string, string>> = {
    NARA_REGISTERED_INDUSTRIES: "나라장터 등록 업종",
    G2B_CAPABILITY_REPORT: "조달업체 정보",
    PUBLIC_PROCUREMENT_CONSTRUCTION_PERFORMANCE: "공공조달 공사실적",
  };
  return labels[type] ?? type;
}

function stepStatusLabel(status: string): string {
  if (["SUCCESS", "NO_DATA"].includes(status)) return "확인 완료";
  if (["IDENTITY_MISMATCH", "PERMANENT_FAILURE"].includes(status)) return "확인 실패";
  if (status === "CANCELLED") return "취소됨";
  if (status === "TRANSIENT_FAILURE") return "재시도 대기";
  return "확인 중";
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
