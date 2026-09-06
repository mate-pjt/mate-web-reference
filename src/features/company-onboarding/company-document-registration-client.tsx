"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import type {
  CompanyDocumentProcessingResponse,
  CompanyRegistrationProposalResponse,
  IndustrySearchItemResponse,
  VerifiedCompanyRegistrationResponse,
} from "@/data/company-onboarding/api-types";
import {
  CompanyOnboardingApiError,
  completeCompanyDocumentUpload,
  getCompanyDocumentProcessing,
  getCompanyRegistrationProposal,
  registerVerifiedCompany,
  retryBusinessRegistrationVerification,
  retryCompanyDocumentOcr,
  sha256Hex,
  uploadCompanyDocumentObject,
} from "@/data/company-onboarding/client";
import {
  clearCompanyDocumentBrowserState,
  digestCompanyDocumentMetadata,
  loadCompanyDocumentBrowserState,
  shouldClearCompanyDocumentStateAfterReadError,
  type CompanyDocumentBrowserState,
} from "@/data/company-onboarding/document-session";
import { resolvePendingDocumentRecoveryUi } from "@/data/company-onboarding/document-recovery-ui";
import { companyRegistrationFlowKey } from "@/data/company-onboarding/company-business-number-correction-state";
import {
  CompanyDocumentMetadataMismatchError,
  openCompanyDocumentUploadSession,
} from "@/data/company-onboarding/document-upload-execution";
import { resolveCompanyDocumentUploadPlan } from "@/data/company-onboarding/document-upload-plan";
import {
  getPublicInformationComparisonNotice,
  isCompanyDocumentPollingStatus,
  resolveCompanyDocumentFailureRecovery,
  requiresCompanyDocumentReupload,
} from "@/data/company-onboarding/status";
import { CompanyOnboardingAccess } from "./company-onboarding-access";
import {
  CompanyRegistrationFlow,
  type CompanyRegistrationSubmission,
} from "./company-registration-flow";
import { getCompanyRegistrationErrorMessage } from "./company-registration-error-message";

const ALLOWED_CONTENT_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const MAX_FILE_SIZE = 10 * 1024 * 1024;

type Phase =
  | "select"
  | "uploading"
  | "processing"
  | "confirmation"
  | "already-verified"
  | "error"
  | "complete";
type Recovery = "upload" | "status" | null;

export function CompanyDocumentRegistrationAccess() {
  return (
    <CompanyOnboardingAccess>
      {({ accessToken, accountId, refreshAuthentication }) => (
        <CompanyDocumentRegistrationClient
          accessToken={accessToken}
          accountId={accountId}
          refreshAuthentication={refreshAuthentication}
          key={accountId}
        />
      )}
    </CompanyOnboardingAccess>
  );
}

export function CompanyDocumentRegistrationClient({
  accessToken,
  accountId,
  refreshAuthentication,
}: {
  readonly accessToken: string;
  readonly accountId: number;
  readonly refreshAuthentication: () => Promise<unknown>;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const registrationAttemptRef = useRef<{ readonly key: string; readonly payload: string } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>("select");
  const [processing, setProcessing] = useState<CompanyDocumentProcessingResponse | null>(null);
  const [proposal, setProposal] = useState<CompanyRegistrationProposalResponse | null>(null);
  const [browserState, setBrowserState] = useState<CompanyDocumentBrowserState | null>(null);
  const [uploadInterrupted, setUploadInterrupted] = useState(false);
  const [recovery, setRecovery] = useState<Recovery>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [registrationError, setRegistrationError] = useState<string | null>(null);
  const [registrationResult, setRegistrationResult] = useState<VerifiedCompanyRegistrationResponse | null>(null);
  const [selectedPrimaryIndustry, setSelectedPrimaryIndustry] = useState<IndustrySearchItemResponse | null>(null);
  const [registering, setRegistering] = useState(false);
  const pendingRecoveryUi = resolvePendingDocumentRecoveryUi(browserState, "REQUEST_FAILED");

  const loadProcessing = useCallback(async (documentId: string) => {
    const next = await getCompanyDocumentProcessing(accessToken, documentId);
    setProcessing(next);
    setError(null);
    setRecovery(null);

    if (next.status === "UPLOAD_READY") {
      setUploadInterrupted(true);
      setNotice("업로드가 완료되지 않은 문서가 있어요. 같은 파일을 다시 선택하면 이어서 올립니다.");
      setPhase("select");
      return;
    }
    setUploadInterrupted(false);
    setNotice(null);

    if (next.status === "COMPANY_CONFIRMATION_REQUIRED" && next.proposalId) {
      try {
        const nextProposal = await getCompanyRegistrationProposal(accessToken, next.proposalId);
        setProposal(nextProposal);
        setSelectedPrimaryIndustry(null);
        setPhase("confirmation");
      } catch (caught) {
        if (
          caught instanceof CompanyOnboardingApiError &&
          caught.code === "COMPANY_ALREADY_VERIFIED"
        ) {
          clearCompanyDocumentBrowserState(window.sessionStorage);
          setBrowserState(null);
          setPhase("already-verified");
          return;
        }
        if (
          caught instanceof CompanyOnboardingApiError &&
          caught.code === "CM005"
        ) {
          setError(getCompanyRegistrationErrorMessage(caught));
          setRecovery("status");
          setPhase("error");
          return;
        }
        throw caught;
      }
      return;
    }
    if (next.status === "VERIFIED") {
      clearCompanyDocumentBrowserState(window.sessionStorage);
      setBrowserState(null);
      setPhase("complete");
      return;
    }
    if (requiresCompanyDocumentReupload(next.status) || next.status === "VERIFICATION_FAILED") {
      setPhase("error");
      return;
    }
    if (!isCompanyDocumentPollingStatus(next.status)) {
      setError("현재 문서 상태로는 등록을 계속할 수 없어요. 새 문서를 올려 주세요.");
      setPhase("error");
      return;
    }
    setPhase("processing");
  }, [accessToken]);

  useEffect(() => {
    const restored = loadCompanyDocumentBrowserState(window.sessionStorage, accountId);
    if (!restored) return;
    let active = true;
    void Promise.resolve()
      .then(async () => {
        if (!active) return;
        setBrowserState(restored);
        if (restored.state === "PENDING") {
          setUploadInterrupted(true);
          setNotice("이전 문서 생성 요청을 확인해야 해요. 같은 파일을 다시 선택하면 안전하게 이어갑니다.");
          setPhase("select");
          return;
        }
        setPhase("processing");
        await loadProcessing(restored.documentId);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        if (
          caught instanceof CompanyOnboardingApiError &&
          shouldClearCompanyDocumentStateAfterReadError(restored, caught.status)
        ) {
          clearCompanyDocumentBrowserState(window.sessionStorage);
          setBrowserState(null);
          setPhase("select");
          return;
        }
        setError("진행 중이던 문서 상태를 불러오지 못했어요.");
        setRecovery("status");
        setPhase("error");
      });
    return () => {
      active = false;
    };
  }, [accountId, loadProcessing]);

  useEffect(() => {
    if (phase !== "processing" || !processing || !isCompanyDocumentPollingStatus(processing.status)) return;

    const timer = window.setTimeout(() => {
      void loadProcessing(processing.documentId).catch(() => {
        setError("처리 상태를 불러오지 못했어요. 잠시 후 다시 확인해 주세요.");
        setRecovery("status");
        setPhase("error");
      });
    }, 1_000);
    return () => window.clearTimeout(timer);
  }, [loadProcessing, phase, processing]);

  function chooseFile(nextFile: File | null) {
    setError(null);
    setNotice(null);
    if (!nextFile) {
      setFile(null);
      return;
    }
    if (!ALLOWED_CONTENT_TYPES.has(nextFile.type)) {
      setError("PDF, JPG, PNG 형식의 사업자등록증명만 올릴 수 있어요.");
      setFile(null);
      return;
    }
    if (nextFile.size < 1 || nextFile.size > MAX_FILE_SIZE) {
      setError("파일 크기는 10MB 이하여야 해요.");
      setFile(null);
      return;
    }
    setFile(nextFile);
  }

  async function startUpload() {
    if (!file || phase === "uploading") return;
    setPhase("uploading");
    setError(null);
    setNotice(null);
    setRecovery(null);
    let uploadSessionCreated = false;
    let uploadedDocumentId: string | null = null;
    try {
      const metadata = {
        documentType: "BUSINESS_REGISTRATION",
        originalFilename: file.name,
        contentType: file.type,
        sizeBytes: file.size,
        sha256: await sha256Hex(file),
      } as const;
      const metadataDigest = await digestCompanyDocumentMetadata(metadata);
      const uploadPlan = resolveCompanyDocumentUploadPlan({
        browserState,
        processing,
        uploadInterrupted,
        ownerAccountId: accountId,
        newIdempotencyKey: crypto.randomUUID(),
        metadataDigest,
      });
      const { created } = await openCompanyDocumentUploadSession({
        accessToken,
        metadata,
        onStateChange: setBrowserState,
        plan: uploadPlan,
        storage: window.sessionStorage,
      });
      uploadSessionCreated = true;
      uploadedDocumentId = created.documentId;
      await uploadCompanyDocumentObject(created.upload, file);
      await completeCompanyDocumentUpload(accessToken, created.documentId, created.versionId);
      setUploadInterrupted(false);
    } catch (caught) {
      const storedState = loadCompanyDocumentBrowserState(window.sessionStorage, accountId);
      const recoverable = uploadSessionCreated || uploadInterrupted || storedState?.state === "PENDING";
      setError(caught instanceof CompanyDocumentMetadataMismatchError
        ? "이전 요청을 복구하려면 그때 선택한 것과 같은 파일을 올려 주세요."
        : "문서를 업로드하지 못했어요. 파일을 확인한 뒤 다시 시도해 주세요.");
      setBrowserState(storedState);
      setUploadInterrupted(recoverable);
      setRecovery(recoverable ? "upload" : null);
      setPhase("error");
      return;
    }
    try {
      await loadProcessing(uploadedDocumentId!);
    } catch {
      setError("업로드는 완료됐지만 처리 상태를 불러오지 못했어요.");
      setRecovery("status");
      setPhase("error");
    }
  }

  async function retryCurrent() {
    if (!processing?.canRetry) return;
    setPhase("processing");
    setError(null);
    setRecovery(null);
    try {
      if (processing.status === "VERIFICATION_FAILED") {
        await retryBusinessRegistrationVerification(
          accessToken,
          crypto.randomUUID(),
          processing.documentId,
          processing.versionId,
        );
      } else {
        await retryCompanyDocumentOcr(
          accessToken,
          crypto.randomUUID(),
          processing.documentId,
          processing.versionId,
        );
      }
      await loadProcessing(processing.documentId);
    } catch {
      setError("재시도를 시작하지 못했어요. 잠시 후 다시 시도해 주세요.");
      setRecovery("status");
      setPhase("error");
    }
  }

  function prepareReupload() {
    setFile(null);
    setProposal(null);
    setError(null);
    setNotice(null);
    setRecovery(null);
    setRegistrationError(null);
    setRegistrationResult(null);
    setSelectedPrimaryIndustry(null);
    registrationAttemptRef.current = null;
    setUploadInterrupted(false);
    setPhase("select");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function registerCompany(selection: CompanyRegistrationSubmission) {
    if (!proposal || registering) return;
    const {
      businessNumberCorrectionChoice,
      conflictChoice,
      positionName,
      preferredBidNoticeAmountRange,
      representative,
    } = selection;
    const primaryIndustryCode = selectedPrimaryIndustry?.code
      ?? proposal.primaryIndustry?.code
      ?? proposal.companyProfile.primaryIndustry?.code;
    if (!primaryIndustryCode) {
      setRegistrationError("주력 업종을 확인해야 인증 회사를 등록할 수 있어요.");
      return;
    }

    setRegistering(true);
    setRegistrationError(null);
    try {
      const request = {
        proposalId: proposal.proposalId,
        documentId: proposal.documentId,
        versionId: proposal.versionId,
        revision: proposal.revision,
        telephoneNumber: proposal.telephoneNumber ?? proposal.companyProfile.telephoneNumber ?? undefined,
        primaryIndustryCode,
        preferredBidNoticeAmountRange,
        representative,
        ...(positionName ? { positionName } : {}),
        ...(businessNumberCorrectionChoice ? { businessNumberCorrectionChoice } : {}),
        ...(conflictChoice ? { conflictChoice } : {}),
      };
      const payload = JSON.stringify(request);
      const previousAttempt = registrationAttemptRef.current;
      const idempotencyKey = previousAttempt?.payload === payload
        ? previousAttempt.key
        : crypto.randomUUID();
      registrationAttemptRef.current = { key: idempotencyKey, payload };
      const result = await registerVerifiedCompany(accessToken, idempotencyKey, request);
      setRegistrationResult(result);
      clearCompanyDocumentBrowserState(window.sessionStorage);
      setBrowserState(null);
      try {
        await refreshAuthentication();
      } catch {
        window.location.assign("/bids");
        return;
      }
      setPhase("complete");
    } catch (caught) {
      if (
        caught instanceof CompanyOnboardingApiError &&
        caught.code === "COMPANY_ALREADY_VERIFIED"
      ) {
        clearCompanyDocumentBrowserState(window.sessionStorage);
        setBrowserState(null);
        setPhase("already-verified");
        return;
      }
      setRegistrationError(getCompanyRegistrationErrorMessage(caught));
    } finally {
      setRegistering(false);
    }
  }

  function preparePendingReplay() {
    if (!pendingRecoveryUi) return;
    setProposal(null);
    setFile(null);
    setError(null);
    setNotice("이전에 선택한 것과 같은 파일을 올리면 동일한 요청을 다시 확인합니다.");
    setRecovery(null);
    setUploadInterrupted(true);
    setPhase("select");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function retryStatus() {
    const documentId = browserState && "documentId" in browserState
      ? browserState.documentId
      : processing?.documentId;
    if (!documentId) {
      prepareReupload();
      return;
    }
    setPhase("processing");
    setError(null);
    setRecovery(null);
    try {
      await loadProcessing(documentId);
    } catch {
      setError("처리 상태를 아직 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
      setRecovery("status");
      setPhase("error");
    }
  }

  if (phase === "already-verified") {
    return (
      <StatePanel
        title="이미 Mate에 인증된 회사예요"
        description="새 회사를 다시 등록하지 않고 기존 회사에 소속을 신청해 주세요."
      >
        <ButtonLink href="/auth/company/find" size="lg">
          기존 회사에 소속 신청하기
        </ButtonLink>
      </StatePanel>
    );
  }

  if (phase === "confirmation" && proposal) {
    return (
      <CompanyRegistrationFlow
        alternativeHref="/auth/company/register/business-number"
        alternativeLabel="사업자번호로 조회"
        basicInformationSourceLabel="사업자등록증명에서 확인한 기본정보"
        businessNumberCorrection={proposal.businessNumberCorrection}
        conflict={proposal.conflict}
        description="회사명과 사업장 주소를 포함해 사업자등록증명과 사업자 진위 확인을 통과한 정보입니다."
        differenceNotice={getPublicInformationComparisonNotice(proposal.publicInformationComparison)}
        error={registrationError}
        key={companyRegistrationFlowKey(proposal)}
        onRestart={prepareReupload}
        onSubmit={(selection) => void registerCompany(selection)}
        primaryIndustrySelection={proposal.primaryIndustrySelectionRequired ? {
          accessToken,
          onSelect: setSelectedPrimaryIndustry,
          selected: selectedPrimaryIndustry,
        } : undefined}
        profile={{
          ...proposal.companyProfile,
          companyName: proposal.companyName,
          baseAddress: proposal.baseAddress,
          detailAddress: null,
          telephoneNumber: proposal.telephoneNumber ?? proposal.companyProfile.telephoneNumber,
          primaryIndustry: proposal.primaryIndustry ?? proposal.companyProfile.primaryIndustry,
        }}
        publicProfileDescription="나라장터·G2B 등 공개정보로 보강한 업종, 시공능력과 인증 정보입니다. 확인되지 않은 값은 등록 후 보완할 수 있어요."
        restartLabel="재업로드"
        separatePublicInformation
        submitting={registering}
      />
    );
  }

  if (phase === "complete") {
    if (registrationResult?.conflict) {
      const mergeCase = registrationResult.conflict;
      const crossCompany = mergeCase.type === "CROSS_COMPANY";
      return (
        <StatePanel
          title={crossCompany ? "새 인증 회사 등록이 완료됐어요" : "기존 회사 인증이 완료됐어요"}
          description={crossCompany
            ? "별도 인증 회사가 등록됐습니다. 기존 회사에 합치기를 제안하거나 진행 상태를 확인해 주세요. 구성원·권한·정보는 검토와 최종화 없이 이전되지 않습니다."
            : "기존 구성원의 직급과 권한을 확인해야 합니다."}
        >
          <ButtonLink
            href={`/my/company-merge/${mergeCase.caseId}?companyId=${mergeCase.verifiedCompanyId}`}
            size="lg"
          >
            {crossCompany ? "합치기 제안·진행 상태 확인하기" : "구성원 검토 확인하기"}
          </ButtonLink>
          {mergeCase.decisionDueAt ? (
            <p className="mt-3 type-caption-3 text-grayscale-500">
              요청 가능 기한 {formatDateTime(mergeCase.decisionDueAt)}
            </p>
          ) : null}
        </StatePanel>
      );
    }
    return (
      <StatePanel
        title={registrationResult?.registrationMode === "CONVERTED"
          ? "기존 회사를 인증 회사로 전환했어요"
          : "인증 회사 등록이 완료됐어요"}
        description={registrationResult?.registrationMode === "CONVERTED"
          ? "기존 구성원과 권한은 그대로 유지됩니다."
          : "첫 구성원은 관리자 권한으로 등록됐어요. 이제 회사 정보와 입찰공고를 확인할 수 있습니다."}
      >
        <ButtonLink href="/bids" size="lg">입찰공고 바로 확인하기</ButtonLink>
      </StatePanel>
    );
  }

  if (phase === "processing" || phase === "uploading") {
    const label = phase === "uploading" ? "사업자등록증명을 안전하게 올리고 있어요." : statusLabel(processing?.status);
    return (
      <StatePanel loading title="회사 정보를 확인하고 있어요" description={label}>
        {processing?.extractedFields ? (
          <div className="mt-6 rounded-xl bg-grayscale-50 p-4 text-left type-body-8 text-grayscale-700">
            <p>사업자등록번호 {processing.extractedFields.businessNumber}</p>
            <p className="mt-1">회사명 {processing.extractedFields.companyName}</p>
            <p className="mt-1">대표자 {processing.extractedFields.representativeName}</p>
            <p className="mt-1">개업일 {processing.extractedFields.openingDate}</p>
            <p className="mt-1">사업장 주소 {processing.extractedFields.businessAddress}</p>
            {processing.extractedFields.issueDate ? <p className="mt-1">발급일 {processing.extractedFields.issueDate}</p> : null}
          </div>
        ) : null}
      </StatePanel>
    );
  }

  if (phase === "error") {
    const failureRecovery = processing
      ? resolveCompanyDocumentFailureRecovery(processing)
      : null;
    const sameFileRetryAvailable = failureRecovery === "SAME_FILE_RETRY" && recovery === null;
    const reuploadRequired = failureRecovery === "REUPLOAD" || processing === null;
    return (
      <StatePanel
        title={recovery
          ? "처리 상태를 다시 확인해 주세요"
          : sameFileRetryAvailable
            ? "확인 시스템에 일시적인 문제가 있어요"
            : reuploadRequired
              ? "문서에서 정보를 확인하지 못했어요"
              : "외부 확인을 완료하지 못했어요"}
        description={error ?? failureMessage(processing)}
      >
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {pendingRecoveryUi ? (
            <>
              <Button onClick={preparePendingReplay} size="lg">{pendingRecoveryUi.primaryLabel}</Button>
              <ButtonLink href="/bids" size="lg" variant="secondary">{pendingRecoveryUi.secondaryLabel}</ButtonLink>
            </>
          ) : (
            recovery === "status" ? (
              <Button onClick={() => void retryStatus()} size="lg">상태 다시 확인</Button>
            ) : recovery === "upload" ? (
              file
                ? <Button onClick={() => void startUpload()} size="lg">업로드 이어서 하기</Button>
                : <Button onClick={prepareReupload} size="lg" variant="secondary">파일 다시 선택</Button>
            ) : sameFileRetryAvailable ? (
              <Button onClick={() => void retryCurrent()} size="lg">같은 파일로 다시 확인</Button>
            ) : (
              <>
                <Button onClick={prepareReupload} size="lg" variant="secondary">재업로드</Button>
                <ButtonLink href="/auth/company/register/business-number" size="lg" variant="secondary">
                  사업자번호로 미인증 등록
                </ButtonLink>
              </>
            )
          )}
        </div>
        {!pendingRecoveryUi ? (
          <ButtonLink className="mt-3" href="/bids" size="lg" variant="text_gray">회사 등록 없이 둘러보기</ButtonLink>
        ) : null}
      </StatePanel>
    );
  }

  return (
    <div>
      <div className="rounded-xl bg-primary-100 px-5 py-4 type-body-7 text-primary-800">
        최근 30일 이내 발급된 정확한 <strong>사업자등록증명</strong>을 올려주세요.
        사업자등록증이나 다른 문서는 인증에 사용할 수 없어요.
      </div>
      {notice ? <p className="mt-4 rounded-xl bg-grayscale-50 p-4 type-body-8 text-grayscale-700">{notice}</p> : null}
      {pendingRecoveryUi ? (
        <div className="mt-3 flex items-center gap-3">
          <Button onClick={() => fileInputRef.current?.click()} size="sm" variant="text_darkblue">
            {pendingRecoveryUi.primaryLabel}
          </Button>
          <ButtonLink href="/bids" size="sm" variant="text_gray">{pendingRecoveryUi.secondaryLabel}</ButtonLink>
        </div>
      ) : null}

      <button
        className="mt-4 flex min-h-64 w-full cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-grayscale-300 bg-grayscale-50 p-8 hover:border-primary-400 hover:bg-primary-100"
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          chooseFile(event.dataTransfer.files.item(0));
        }}
        type="button"
      >
        <span aria-hidden className="text-5xl">📄</span>
        <strong className="mt-4 type-body-2 text-grayscale-800">
          {file ? file.name : "파일을 끌어다 놓거나 클릭해서 선택하세요"}
        </strong>
        <span className="mt-2 type-caption-3 text-grayscale-600">PDF, JPG, PNG · 최대 10MB</span>
      </button>
      <input
        accept="application/pdf,image/jpeg,image/png"
        className="sr-only"
        onChange={(event) => chooseFile(event.target.files?.item(0) ?? null)}
        ref={fileInputRef}
        type="file"
      />
      {error ? <p className="mt-3 type-body-8 text-danger" role="alert">{error}</p> : null}

      <div className="mt-6 rounded-xl bg-grayscale-50 p-5">
        <strong className="type-body-6 text-grayscale-800">확인해 주세요</strong>
        <ul className="mt-3 list-disc space-y-2 pl-5 type-body-8 text-grayscale-600">
          <li>발급 기관은 제한하지 않지만 문서 제목과 실제 양식이 사업자등록증명이어야 합니다.</li>
          <li>모든 면과 글자가 선명하게 보여야 합니다.</li>
          <li>정보가 다르면 재업로드, 사업자번호 조회, 둘러보기 중 선택할 수 있습니다.</li>
        </ul>
      </div>
      <Button className="mt-6 h-14 w-full" disabled={!file} onClick={() => void startUpload()} size="lg">
        {pendingRecoveryUi ? pendingRecoveryUi.primaryLabel : "정보 불러오기"}
      </Button>
    </div>
  );
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function StatePanel({
  children,
  description,
  loading = false,
  title,
}: {
  readonly children?: React.ReactNode;
  readonly description: string;
  readonly loading?: boolean;
  readonly title: string;
}) {
  return (
    <div className="py-12 text-center">
      {loading ? (
        <span aria-hidden className="mx-auto mb-6 block size-10 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" />
      ) : (
        <span aria-hidden className="mb-5 block text-5xl">{title.includes("완료") ? "✅" : "⚠️"}</span>
      )}
      <h2 className="type-heading-7 text-grayscale-900">{title}</h2>
      <p className="mt-3 type-body-8 text-grayscale-600">{description}</p>
      {children}
    </div>
  );
}

function statusLabel(status?: string): string {
  if (status?.startsWith("OCR_")) return "사업자등록증명 종류와 필수 정보를 읽고 있어요.";
  if (status?.startsWith("VERIFICATION_")) return "발급일과 국세청 등록정보를 확인하고 있어요.";
  return "회사 정보를 준비하고 있어요.";
}

function failureMessage(processing: CompanyDocumentProcessingResponse | null): string {
  if (!processing) return "파일을 확인한 뒤 다시 시도해 주세요.";
  if (processing.canRetry) {
    return "업로드한 파일은 그대로 두고 잠시 후 다시 확인할 수 있어요.";
  }
  if (processing.status === "VERIFICATION_REJECTED") {
    return "문서에서 읽은 사업자 정보가 국세청 등록정보와 일치하지 않아요.";
  }
  return "사업자등록증명 종류, 발급일, 회사명, 사업장 주소와 글자 선명도를 확인해 주세요.";
}
