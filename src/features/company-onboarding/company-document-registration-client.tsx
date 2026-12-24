"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import Image from "@/components/ui/figma-image";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import {
  DocumentEntryExit,
  DocumentEntryNotice,
  DocumentEntryPicker,
  DocumentEntryProgress,
  DocumentEntryStage,
} from "@/features/company-documents/document-entry-dialog";
import { DocumentCompanyMembership } from "@/features/company-documents/document-company-membership";
import { CompanyDocumentProgress, CompanyRegistrationStep, SignupAttachmentStep, documentUploadCopy } from "./company-registration-step";
import { PendingAwareBackLink } from "./pending-aware-back-link";
import { CloseIcon } from "@/components/icons";

import { Button, ButtonLink } from "@/components/ui/button";
import { BusinessNumberResult } from "./business-number-result";
import { CompanyMembershipApplicationClient, availabilityMessage } from "./company-membership-application-client";
import { verifiedCompanyContext } from "./verified-company-context";
import type { CompanyMembershipApplicationContextResponse } from "@/data/company-membership/api-types";
import type { CompanyMembershipApplicationDraft } from "@/data/company-membership/application-form-state";
import type {
  BusinessRegistrationExtractedFields,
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
  clearCompanyDocumentReview,
  digestCompanyDocumentMetadata,
  loadCompanyDocumentBrowserState,
  saveCompanyDocumentBrowserState,
  loadCompanyDocumentReviewId,
  rememberCompanyDocumentForReview,
  shouldClearCompanyDocumentStateAfterReadError,
  type CompanyDocumentBrowserState,
  type ResolvedCompanyDocumentSession,
} from "@/data/company-onboarding/document-session";
import { industryTarget } from "@/data/company-onboarding/registration-industries";
import { createServerDocumentSession, findInProgressCompanyDocument, type ResumedCompanyDocument } from "@/data/company-onboarding/document-resume";
import { resolvePendingDocumentRecoveryUi } from "@/data/company-onboarding/document-recovery-ui";
import { companyRegistrationFlowKey } from "@/data/company-onboarding/company-business-number-correction-state";
import {
  CompanyDocumentMetadataMismatchError,
  CompanyDocumentRequestRejectedError,
  companyDocumentFilename,
  openCompanyDocumentUploadSession,
} from "@/data/company-onboarding/document-upload-execution";
import { resolveCompanyDocumentUploadPlan } from "@/data/company-onboarding/document-upload-plan";
import {
  getPublicInformationComparisonNotice,
  inactiveBusinessMessage,
  isCompanyDocumentPollingStatus,
  isInactiveBusiness,
  normalizeBusinessNumber,
  resolveCompanyDocumentFailureRecovery,
  requiresCompanyDocumentReupload,
} from "@/data/company-onboarding/status";
import { CompanyOnboardingAccess } from "./company-onboarding-access";
import {
  CompanyRegistrationFlow,
  type CompanyRegistrationSubmission,
} from "./company-registration-flow";
import { CompanyRegistrationComplete } from "./company-registration-complete";
import { RegistrationManualSave } from "./company-manual-performance";
import { registersIntoExistingCompany, splitRegistrationManualProfile, type RegistrationManualProfile } from "@/data/company-profile/registration-manual-profile";
import { getCompanyRegistrationErrorMessage, isRegistrationIndustryLimitError } from "./company-registration-error-message";

const ALLOWED_CONTENT_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);
const MAX_FILE_SIZE = 10 * 1024 * 1024;

function isFailedDocument({ status }: CompanyDocumentProcessingResponse) {
  return requiresCompanyDocumentReupload(status) || status === "VERIFICATION_FAILED";
}

type Phase =
  | "select"
  | "uploading"
  | "processing"
  | "confirmation"
  | "already-verified"
  | "review-replacement"
  | "rejected"
  | "error"
  | "complete";
type Recovery = "upload" | "status" | null;

function confirmedPrimaryIndustry(proposal: CompanyRegistrationProposalResponse) {
  const { companyProfile, conflict, primaryIndustry } = proposal;
  if (conflict?.reuseMode !== "VERIFY_CURRENT_COMPANY" || proposal.businessNumberCorrection
    || proposal.primaryIndustrySelectionRequired !== false
    || !primaryIndustry?.code.trim() || primaryIndustry.code !== companyProfile.primaryIndustry?.code) return null;
  const matches = companyProfile.registeredIndustries?.filter(item => item.code === primaryIndustry.code);
  return matches?.length === 1 ? industryTarget(matches[0]) : null;
}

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
  onCloseDocumentBox,
}: {
  readonly accessToken: string;
  readonly accountId: number;
  readonly refreshAuthentication: () => Promise<unknown>;
  readonly onCloseDocumentBox?: (action: "leave" | "close" | "refresh" | "registered") => void;
}) {
  const myPage = useSearchParams().get("entry") === "my";
  const signup = !myPage;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadLock = useRef(false);
  const fileChosen = useRef(false);
  const mounted = useRef(false);
  const latestRead = useRef(0);
  const restoredAccount = useRef<number | null>(null);
  const restoredAccountRef = useRef<number | null>(null);
  const registrationAttemptRef = useRef<{ readonly key: string; readonly payload: string } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [fileError, setFileError] = useState<"type" | "size" | null>(null);
  const [phase, setPhase] = useState<Phase>("select");
  const [processing, setProcessing] = useState<CompanyDocumentProcessingResponse | null>(null);
  const [proposal, setProposal] = useState<CompanyRegistrationProposalResponse | null>(null);
  const [reviewDocumentId, setReviewDocumentId] = useState<string | null>(null);
  /** 결과를 모르던 교체 요청이 거절된 서류. 거절 이유를 닫으면 이 서류의 현재 상태부터 다시 확인한다. */
  const [rejectedReplacementId, setRejectedReplacementId] = useState<string | null>(null);
  const [browserState, setBrowserState] = useState<CompanyDocumentBrowserState | null>(null);
  const [uploadInterrupted, setUploadInterrupted] = useState(false);
  const [retryExpired, setRetryExpired] = useState(false);
  const [recovery, setRecovery] = useState<Recovery>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualPerformance, setManualPerformance] = useState<RegistrationManualProfile | null>(null);
  const [registrationError, setRegistrationError] = useState<{
    message: string;
    rejectedIndustryCodes?: readonly string[];
  } | null>(null);
  const [registrationResult, setRegistrationResult] = useState<VerifiedCompanyRegistrationResponse | null>(null);
  const [selectedPrimaryIndustry, setSelectedPrimaryIndustry] = useState<IndustrySearchItemResponse | null>(null);
  const [registering, setRegistering] = useState(false);
  const selectCurrentIndustries = proposal?.conflict?.reuseMode === "VERIFY_CURRENT_COMPANY"
    && proposal.conflict.currentCompanyIndustrySelectionAllowed === true
    && !proposal.businessNumberCorrection;
  // 통합 제안은 별도 인증 회사를 생성한다. 현재 회사 인증과 번호 정정만 기존 보유 업종을 유지한다.
  const preserveIndustries = proposal?.businessNumberCorrection?.decisionRequired ||
    (proposal?.conflict?.decisionRequired && proposal.conflict.reuseMode !== "PROPOSE_MERGE" &&
      !proposal.conflict.allowedChoices.includes("CREATE_NEW_VERIFIED"));
  const pendingRecoveryUi = resolvePendingDocumentRecoveryUi(browserState, "REQUEST_FAILED");

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const saveSession = useCallback((session: ResolvedCompanyDocumentSession) => {
    saveCompanyDocumentBrowserState(window.sessionStorage, session);
    setBrowserState(session);
  }, []);

  /** 창이 닫혔거나 더 새로운 작업이 시작됐으면 거짓이다. 늦게 온 응답이 새 요청 기록과 고른 파일을 덮지 않게 한다. */
  const beginRead = useCallback(() => {
    const id = ++latestRead.current;
    return () => mounted.current && id === latestRead.current;
  }, []);

  const reviewReplacement = useCallback(async (documentId: string) => {
    const isLatest = beginRead();
    setBrowserState(null);
    setReviewDocumentId(documentId);
    setProcessing(null);
    setFile(null);
    setPhase("processing");
    try {
      const current = await getCompanyDocumentProcessing(accessToken, documentId);
      if (!isLatest()) return;
      if (current.documentId === documentId && current.current) {
        if (isFailedDocument(current)) {
          setProcessing(current);
          setRecovery(null);
          setError(`${current.versionNumber}번째 서류입니다. ${failureMessage(current)}`);
          setPhase("error");
          return;
        }
        if (current.status !== "UPLOAD_READY" && isCompanyDocumentPollingStatus(current.status)) {
          setProcessing(current);
          return;
        }
        if (current.status === "COMPANY_CONFIRMATION_REQUIRED" && current.extractedFields?.businessNumber) {
          setProcessing(current);
        }
      } else if (current.documentId === documentId && current.status === "UPLOAD_READY") {
        // 교체하다 끊긴 판본의 업로드 기한이 남아 있다. 기한이 지나면 같은 서류를 다시 교체할 수 있다.
        const session = await createServerDocumentSession(accessToken, accountId, current);
        if (!isLatest()) return;
        saveSession(session);
        setReviewDocumentId(null);
        setProcessing(current);
        setError("앞서 올리던 파일이 아직 처리 중이라 지금은 바꿀 수 없어요. 최대 30분 뒤에 다시 시도해 주세요.");
        setRecovery("status");
        setPhase("error");
        return;
      }
    } catch (caught) {
      if (!isLatest()) return;
      if (caught instanceof CompanyOnboardingApiError && (caught.status === 403 || caught.status === 404)) {
        clearCompanyDocumentReview(window.sessionStorage, accountId);
        setReviewDocumentId(null);
        setPhase("select");
        return;
      }
    }
    setPhase("review-replacement");
  }, [accessToken, accountId, beginRead, saveSession]);

  const guardExit = phase === "select" ? Boolean(file)
    : Boolean(onCloseDocumentBox) && (phase === "confirmation" || phase === "processing" || phase === "uploading");

  useEffect(() => {
    if (!guardExit) return;
    const preventExit = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", preventExit);
    return () => window.removeEventListener("beforeunload", preventExit);
  }, [guardExit]);

  const showProcessing = useCallback(async (
    next: CompanyDocumentProcessingResponse,
    isLatest: () => boolean,
    session?: CompanyDocumentBrowserState | null,
  ) => {
    setProcessing(next);
    setRetryExpired(Boolean(next.retryExpiresAt && Date.parse(next.retryExpiresAt) <= Date.now()));
    setError(null);
    setRecovery(null);

    if (next.status === "UPLOAD_READY") {
      if (session?.state === "RESOLVED" && session.uploadExpired && session.documentId === next.documentId && session.versionId === next.versionId) {
        // 같은 계정·서류 종류에는 활성 문서가 하나만 허용되므로 기존 문서에 새 판본을 올린다.
        setFile(null);
        setUploadInterrupted(false);
        setNotice("업로드 기한이 지나서 새 파일을 첨부해야 해요.");
        setPhase("select");
        return;
      }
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
        if (!isLatest()) return;
        setProposal(nextProposal);
        setSelectedPrimaryIndustry(null);
        setPhase("confirmation");
      } catch (caught) {
        if (!isLatest()) return;
        if (
          caught instanceof CompanyOnboardingApiError &&
          caught.code === "COMPANY_ALREADY_VERIFIED"
        ) {
          rememberCompanyDocumentForReview(window.sessionStorage, accountId, next.documentId);
          setProposal(null);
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
    if (isFailedDocument(next)) {
      setPhase("error");
      return;
    }
    if (!isCompanyDocumentPollingStatus(next.status)) {
      setError("현재 문서 상태로는 등록을 계속할 수 없어요. 새 문서를 올려 주세요.");
      setPhase("error");
      return;
    }
    setPhase("processing");
  }, [accessToken, accountId]);

  const loadProcessing = useCallback(async (documentId: string, session?: CompanyDocumentBrowserState | null) => {
    const isLatest = beginRead();
    try {
      const next = await getCompanyDocumentProcessing(accessToken, documentId);
      if (!isLatest()) return;
      if (session?.state === "RESOLVED" && session.uploadExpired && session.versionId !== next.versionId) {
        // 다른 기기에서 판본을 새로 만들었다. 옛 기록으로는 무엇을 교체할지 알 수 없어 서버 기준으로 다시 만든다.
        session = await createServerDocumentSession(accessToken, accountId, next);
        if (!isLatest()) return;
        saveSession(session);
      }
      await showProcessing(next, isLatest, session);
    } catch (caught) {
      if (isLatest()) throw caught;
    }
  }, [accessToken, accountId, beginRead, saveSession, showProcessing]);

  /** 서버에 남아 있던 진행 중 서류를 그 단계부터 이어 간다. */
  const resumeDocument = useCallback(async ({ processing: found, session }: ResumedCompanyDocument) => {
    saveSession(session);
    restoredAccount.current = accountId;
    // 회사 확인 정보를 불러오는 동안 새 파일을 올리지 못하게 파일 선택 화면을 먼저 닫는다.
    setPhase("processing");
    const isLatest = beginRead();
    try {
      await showProcessing(found, isLatest, session);
      if (found.status === "UPLOAD_READY") setNotice("이전에 올리던 서류가 끝나지 않았어요. 파일을 다시 첨부해 주세요.");
    } catch {
      setError("진행 중이던 문서 상태를 불러오지 못했어요.");
      setRecovery("status");
      setPhase("error");
    }
  }, [accountId, beginRead, saveSession, showProcessing]);

  useEffect(() => {
    // 토큰 갱신은 진행 중인 업로드나 선택한 파일을 과거 세션으로 덮지 않는다.
    if (restoredAccount.current === accountId) return;
    const restored = loadCompanyDocumentBrowserState(window.sessionStorage, accountId);
    let active = true;
    void Promise.resolve()
      .then(async () => {
        if (!active) return;
        // 로그인 갱신이 작성 중인 신청서와 선택 파일을 지우지 않도록 서류 재확인은 첫 진입에만 복원한다.
        if (!restored && restoredAccountRef.current === accountId) return;
        if (!restored) {
          const documentId = loadCompanyDocumentReviewId(window.sessionStorage, accountId);
          if (documentId) {
            restoredAccountRef.current = accountId;
            await reviewReplacement(documentId);
            return;
          }
          // 조회에 실패해도 새로 올릴 수 있다. 진행 중 서류가 있으면 등록이 거절될 때 다시 찾는다.
          const resumed = await findInProgressCompanyDocument(accessToken, accountId).catch(() => null);
          // 창을 닫았으면 버리고, 로그인이 갱신됐으면 새 토큰으로 다시 찾는다.
          if (!active) return;
          restoredAccountRef.current = accountId;
          // 찾는 동안 사용자가 고른 파일은 지우지 않는다.
          if (resumed && !fileChosen.current && !uploadLock.current) await resumeDocument(resumed);
          return;
        }
        restoredAccountRef.current = accountId;
        setBrowserState(restored);
        if (restored.state === "PENDING") {
          setUploadInterrupted(true);
          setNotice("이전 문서 생성 요청을 확인해야 해요. 같은 파일을 다시 선택하면 안전하게 이어갑니다.");
          setPhase("select");
          return;
        }
        setPhase("processing");
        await loadProcessing(restored.documentId, restored);
        if (active) restoredAccount.current = accountId;
      })
      .catch((caught: unknown) => {
        if (!active) return;
        if (
          caught instanceof CompanyOnboardingApiError &&
          restored && shouldClearCompanyDocumentStateAfterReadError(restored, caught.status)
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
  }, [accessToken, accountId, loadProcessing, resumeDocument, reviewReplacement]);

  // 같은 파일 재시도 도중 다른 탭이 판본을 바꿀 수 있어 매번 현재 서류를 다시 확인한다.
  const refreshProcessing = reviewDocumentId ? reviewReplacement : loadProcessing;

  useEffect(() => {
    if (phase !== "processing" || !processing || !isCompanyDocumentPollingStatus(processing.status)) return;

    const timer = window.setTimeout(() => {
      void refreshProcessing(processing.documentId, browserState).catch(() => {
        setError("처리 상태를 불러오지 못했어요. 잠시 후 다시 확인해 주세요.");
        setRecovery("status");
        setPhase("error");
      });
    }, 1_000);
    return () => window.clearTimeout(timer);
  }, [browserState, refreshProcessing, phase, processing]);

  function chooseFile(nextFile: File | null) {
    setError(null);
    setFileError(null);
    setNotice(null);
    if (!nextFile) {
      setFile(null);
      return;
    }
    if (!ALLOWED_CONTENT_TYPES.has(nextFile.type)) {
      setFileError("type");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setFile(null);
      return;
    }
    if (nextFile.size < 1 || nextFile.size > MAX_FILE_SIZE) {
      setFileError("size");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setFile(null);
      return;
    }
    fileChosen.current = true;
    setFile(nextFile);
  }

  async function startUpload() {
    if (!file || phase === "uploading" || uploadLock.current) return;
    uploadLock.current = true;
    restoredAccount.current = accountId;
    const isLatest = beginRead();
    setPhase("uploading");
    setError(null);
    setNotice(null);
    setRecovery(null);
    let uploadSessionCreated = false;
    let objectUploaded = false;
    let uploadKey: string | null = null;
    let uploadedDocumentId: string | null = null;
    try {
      const selected = {
        documentType: "BUSINESS_REGISTRATION",
        originalFilename: file.name,
        contentType: file.type,
        sizeBytes: file.size,
        sha256: await sha256Hex(file),
      } as const;
      // 같은 파일인지는 사용자가 고른 이름으로 비교하고, 서버에는 받는 확장자로 맞춘 이름을 보낸다.
      const metadataDigest = await digestCompanyDocumentMetadata(selected);
      const metadata = { ...selected, originalFilename: companyDocumentFilename(file) };
      const uploadPlan = resolveCompanyDocumentUploadPlan({
        browserState,
        processing,
        reviewedReplacement: processing?.current && processing.documentId === reviewDocumentId ? processing : null,
        uploadInterrupted,
        ownerAccountId: accountId,
        newIdempotencyKey: crypto.randomUUID(),
        metadataDigest,
      });
      uploadKey = uploadPlan.idempotencyKey;
      const { created } = await openCompanyDocumentUploadSession({
        accessToken,
        metadata,
        onStateChange: setBrowserState,
        plan: uploadPlan,
        storage: window.sessionStorage,
      });
      uploadSessionCreated = true;
      setReviewDocumentId(null);
      uploadedDocumentId = created.documentId;
      await uploadCompanyDocumentObject(created.upload, file);
      objectUploaded = true;
      await completeCompanyDocumentUpload(accessToken, created.documentId, created.versionId);
      setUploadInterrupted(false);
    } catch (caught) {
      uploadLock.current = false;
      const storedState = loadCompanyDocumentBrowserState(window.sessionStorage, accountId);
      // 판본 충돌은 서버가 요청을 거절한 경우다. 응답 유실만 같은 요청으로 복구한다.
      if (!uploadSessionCreated && caught instanceof CompanyOnboardingApiError &&
        caught.status === 409 && caught.code === "COMPANY_DOCUMENT_VERSION_CONFLICT" &&
        storedState?.state === "PENDING" && storedState.idempotencyKey === uploadKey) {
        if (storedState.kind === "INITIAL") {
          // 이미 진행 중인 서류가 있어 새로 등록할 수 없다. 조회에 실패하면 아래에서 같은 요청으로 다시 확인하게 한다.
          const resumed = await findInProgressCompanyDocument(accessToken, accountId).catch(() => undefined);
          if (!isLatest()) return;
          if (resumed) {
            await resumeDocument(resumed);
            return;
          }
          if (resumed === null) {
            clearCompanyDocumentBrowserState(window.sessionStorage);
            setBrowserState(null);
            setUploadInterrupted(false);
            setPhase("rejected");
            return;
          }
        } else {
          rememberCompanyDocumentForReview(window.sessionStorage, accountId, storedState.documentId);
          await reviewReplacement(storedState.documentId);
          return;
        }
      }
      // 서버가 확실히 거절한 요청은 대기 상태가 이미 풀렸다. 같은 파일을 요구하지 않고 다시 고르게 한다.
      if (caught instanceof CompanyDocumentRequestRejectedError) {
        setUploadInterrupted(false);
        const reviewId = loadCompanyDocumentReviewId(window.sessionStorage, accountId);
        setRejectedReplacementId(reviewId === reviewDocumentId ? null : reviewId);
        if (caught.status === 415 || caught.status === 413) {
          if (fileInputRef.current) fileInputRef.current.value = "";
          setFile(null);
          setFileError(caught.status === 415 ? "type" : "size");
          setPhase("select");
          return;
        }
        setPhase("rejected");
        return;
      }
      if (onCloseDocumentBox && objectUploaded && storedState?.state === "RESOLVED") {
        const expired = caught instanceof CompanyOnboardingApiError && caught.code === "COMPANY_DOCUMENT_UPLOAD_SESSION_EXPIRED";
        if (expired) {
          const expiredSession = { ...storedState, uploadExpired: true } as const;
          saveCompanyDocumentBrowserState(window.sessionStorage, expiredSession);
          setBrowserState(expiredSession);
        }
        setRecovery("status");
        setError(expired ? "업로드 기한이 지났어요. 서류 상태를 확인한 후 다시 첨부해 주세요." : "파일 전송 후 완료 여부를 확인하지 못했어요.");
        setPhase("error");
        return;
      }
      const mismatch = caught instanceof CompanyDocumentMetadataMismatchError;
      const recoverable = uploadSessionCreated || uploadInterrupted || storedState?.state === "PENDING";
      setError(mismatch
        ? "이전 요청을 복구하려면 그때 선택한 것과 같은 파일을 올려 주세요."
        : "문서를 업로드하지 못했어요. 파일을 확인한 뒤 다시 시도해 주세요.");
      setBrowserState(storedState);
      setUploadInterrupted(recoverable);
      setRecovery(recoverable && !mismatch ? "upload" : null);
      setPhase("error");
      return;
    }
    try {
      await loadProcessing(uploadedDocumentId!);
    } catch {
      setError("업로드는 완료됐지만 처리 상태를 불러오지 못했어요.");
      setRecovery("status");
      setPhase("error");
    } finally {
      uploadLock.current = false;
    }
  }

  async function retryCurrent() {
    if (!processing?.canRetry) return;
    if (onCloseDocumentBox && processing.retryExpiresAt && Date.parse(processing.retryExpiresAt) <= Date.now()) {
      setRetryExpired(true);
      return;
    }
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
      await refreshProcessing(processing.documentId, browserState);
    } catch {
      setError("재시도를 시작하지 못했어요. 잠시 후 다시 시도해 주세요.");
      setRecovery("status");
      setPhase("error");
    }
  }

  function closeFileError() {
    setFileError(null);
    if (rejectedReplacementId) prepareReupload();
  }

  function prepareReupload() {
    if (rejectedReplacementId) {
      setRejectedReplacementId(null);
      void reviewReplacement(rejectedReplacementId);
      return;
    }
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
    // 금액 없이 답한 면허는 충돌·번호 정정 때도 등록 요청으로 보내고, 기존 평가·인증 수정은 등록 뒤 따로 저장한다.
    const { manualProfile, afterRegistration } = splitRegistrationManualProfile(selection.manualPerformance ?? null, proposal.companyProfile, { existingCompany: registersIntoExistingCompany(selection) });
    setManualPerformance(afterRegistration);
    const registrationChoice = selection.verifyCurrentCompanyId !== undefined
      ? { verifyCurrentCompanyId: selection.verifyCurrentCompanyId, conflictChoice: selection.conflictChoice }
      : {
          representative: selection.representative,
          ...(selection.positionName ? { positionName: selection.positionName } : {}),
          ...(selection.businessNumberCorrectionChoice ? { businessNumberCorrectionChoice: selection.businessNumberCorrectionChoice } : {}),
          ...(selection.conflictChoice ? { conflictChoice: selection.conflictChoice } : {}),
        };
    const primaryIndustryCode = selection.primaryIndustryCode ?? selectedPrimaryIndustry?.code
      ?? proposal.primaryIndustry?.code
      ?? proposal.companyProfile.primaryIndustry?.code;
    if (!primaryIndustryCode) {
      setRegistrationError({ message: "주력 업종을 확인해야 인증 회사를 등록할 수 있어요." });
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
        ...(selection.industryCodes && (!preserveIndustries || selectCurrentIndustries) ? { industryCodes: selection.industryCodes } : {}),
        preferredBidNoticeAmountRange: selection.preferredBidNoticeAmountRange,
        ...registrationChoice,
        ...(manualProfile ? { manualProfile } : {}),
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
        // Preserve completion and manual edits; the completion screen can retry authentication.
      }
      setPhase("complete");
    } catch (caught) {
      if (
        caught instanceof CompanyOnboardingApiError &&
        caught.code === "COMPANY_ALREADY_VERIFIED"
      ) {
        if (browserState?.state === "RESOLVED") {
          rememberCompanyDocumentForReview(window.sessionStorage, accountId, browserState.documentId);
        }
        setPhase("already-verified");
        return;
      }
      setRegistrationError({
        message: getCompanyRegistrationErrorMessage(caught, selectCurrentIndustries ? "multiple" : selectedPrimaryIndustry ? "primary" : "fixed"),
        rejectedIndustryCodes: isRegistrationIndustryLimitError(caught) ? selection.industryCodes ?? [primaryIndustryCode] : undefined,
      });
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
      await refreshProcessing(documentId, browserState);
    } catch {
      setError("처리 상태를 아직 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
      setRecovery("status");
      setPhase("error");
    }
  }

  function documentStage(children: ReactNode, saving = false) {
    if (!onCloseDocumentBox) return children;
    return <DocumentEntryStage onClose={() => {
      if (!registering && !saving) onCloseDocumentBox(phase === "complete" ? "refresh" : phase === "confirmation" ? "leave" : "close");
    }}>{children}</DocumentEntryStage>;
  }

  if (phase === "review-replacement" && reviewDocumentId) {
    const fields = processing?.extractedFields;
    return (
      <StatePanel
        title="현재 서류를 확인해 주세요"
        description={fields
          ? `${fields.companyName} · 사업자번호 ${fields.businessNumber} · ${processing.versionNumber}번째 서류입니다. 이 서류를 새 파일로 교체할까요?`
          : "현재 서류를 확인할 수 없어요. 잠시 후 다시 확인해 주세요."}
      >
        {fields
          ? <Button onClick={prepareReupload} size="lg">이 서류 교체하기</Button>
          : <Button onClick={() => void reviewReplacement(reviewDocumentId)} size="lg">상태 다시 확인</Button>}
        <ButtonLink href="/auth/company/find" size="lg" variant="secondary">회사 찾기</ButtonLink>
      </StatePanel>
    );
  }

  if (phase === "already-verified") {
    const document = processing?.extractedFields;
    const matchesDocument = processing?.current && document?.businessNumber && browserState?.state === "RESOLVED" &&
      browserState.documentId === processing.documentId && browserState.versionId === processing.versionId &&
      (!proposal || (proposal.documentId === processing.documentId && proposal.versionId === processing.versionId &&
        normalizeBusinessNumber(proposal.businessNumber) === normalizeBusinessNumber(document.businessNumber)));
    if (onCloseDocumentBox) {
      const fallback = (
        <StatePanel
          title="이미 Mate에 인증된 회사예요"
          description="새 회사를 다시 등록하지 않고 기존 회사에 소속을 신청해 주세요."
        >
          <ButtonLink href="/auth/company/find" size="lg">
            기존 회사에 소속 신청하기
          </ButtonLink>
        </StatePanel>
      );
      if (!matchesDocument) return documentStage(fallback);
      return <DocumentCompanyMembership
        accessToken={accessToken}
        document={document}
        telephone={proposal?.telephoneNumber ?? proposal?.companyProfile.telephoneNumber ?? null}
        onClose={() => onCloseDocumentBox("close")}
        fallback={fallback}
      />;
    }
    if (matchesDocument) {
      return <VerifiedDocumentResult
        key={processing.versionId}
        accessToken={accessToken}
        document={document}
        telephone={proposal?.telephoneNumber?.trim() || proposal?.companyProfile.telephoneNumber?.trim() || processing.proposedTelephoneNumber || null}
        onBack={prepareReupload}
      />;
    }
    return <VerifiedCompanyFallback onBack={() => {
      if (browserState?.state === "RESOLVED") void reviewReplacement(browserState.documentId);
    }} />;
  }

  if (phase === "confirmation" && proposal) {
    return documentStage(
      <CompanyRegistrationFlow
        onDocumentBoxBack={onCloseDocumentBox ? () => onCloseDocumentBox("leave") : undefined}
        alternativeHref="/auth/company/register/business-number"
        alternativeLabel="사업자번호로 조회"
        basicInformationSourceLabel="서류와 공개정보로 확인한 회사 정보"
        businessNumberCorrection={proposal.businessNumberCorrection}
        conflict={proposal.conflict}
        description="회사명과 사업장 주소를 포함해 사업자등록증명과 사업자 진위 확인을 통과한 정보입니다."
        differenceNotice={getPublicInformationComparisonNotice(proposal.publicInformationComparison)}
        error={registrationError?.message}
        initialResolvedIndustry={preserveIndustries && !selectedPrimaryIndustry ? confirmedPrimaryIndustry(proposal) : null}
        key={companyRegistrationFlowKey(proposal)}
        onRestart={prepareReupload}
        onRetryPerformance={proposal.performanceLookupFailed === true ? prepareReupload : undefined}
        onSubmit={(selection) => void registerCompany(selection)}
        primaryIndustrySelection={selectCurrentIndustries ? {
          accessToken,
          multiple: true,
          rejectedIndustryCodes: registrationError?.rejectedIndustryCodes,
          required: proposal.primaryIndustrySelectionRequired,
        } : preserveIndustries ? {
          accessToken,
          onSelect: setSelectedPrimaryIndustry,
          rejectedIndustryCodes: registrationError?.rejectedIndustryCodes,
          selected: selectedPrimaryIndustry,
          required: proposal.primaryIndustrySelectionRequired,
        } : { accessToken, multiple: true }}
        profile={{
          ...proposal.companyProfile,
          companyName: proposal.companyName,
          openingDate: proposal.companyProfile.openingDate ?? proposal.openingDate,
          baseAddress: proposal.baseAddress,
          detailAddress: null,
          telephoneNumber: proposal.telephoneNumber ?? proposal.companyProfile.telephoneNumber,
          primaryIndustry: proposal.primaryIndustry ?? proposal.companyProfile.primaryIndustry,
        }}
        publicProfileDescription="나라장터·G2B 등 공개정보로 보강한 업종, 시공능력과 인증 정보입니다. 확인되지 않은 값은 등록 후 보완할 수 있어요."
        restartLabel="재업로드"
        submitting={registering}
      />
    );
  }

  if (phase === "complete") {
    if (registrationResult?.conflict) {
      const mergeCase = registrationResult.conflict;
      const crossCompany = mergeCase.type === "CROSS_COMPANY";
      const reviewStage = (content: ReactNode, saving: boolean) => documentStage(
        <StatePanel
          title={crossCompany ? "새 인증 회사 등록이 완료됐어요" : "기존 회사 인증이 완료됐어요"}
          description={crossCompany
            ? "별도 인증 회사가 등록됐습니다. 기존 회사에 합치기를 제안하거나 진행 상태를 확인해 주세요. 구성원·권한·정보는 검토와 최종화 없이 이전되지 않습니다."
            : "기존 구성원의 직급과 권한을 확인해야 합니다."}
        >
          {content}
          {mergeCase.decisionDueAt ? (
            <p className="mt-3 type-caption-3 text-grayscale-500">
              요청 가능 기한 {formatDateTime(mergeCase.decisionDueAt)}
            </p>
          ) : null}
        </StatePanel>,
        saving,
      );
      return (
        <RegistrationManualSave companyId={registrationResult.companyId} draft={manualPerformance} renderStage={reviewStage}>
          <ButtonLink
            href={`/my/company-merge/${mergeCase.caseId}?companyId=${mergeCase.verifiedCompanyId}`}
            size="lg"
          >
            {crossCompany ? "합치기 제안·진행 상태 확인하기" : "구성원 검토 확인하기"}
          </ButtonLink>
        </RegistrationManualSave>
      );
    }
    if (onCloseDocumentBox) {
      const done = <DocumentEntryFinished onFinish={() => onCloseDocumentBox("registered")} />;
      if (!registrationResult || !manualPerformance) return done;
      return (
        <RegistrationManualSave companyId={registrationResult.companyId} draft={manualPerformance} renderStage={documentStage}>
          {done}
        </RegistrationManualSave>
      );
    }
    const completion = (
      <StatePanel
        title={registrationResult?.registrationMode === "CONVERTED"
          ? "기존 회사를 인증 회사로 전환했어요"
          : "인증 회사 등록이 완료됐어요"}
        description={registrationResult?.registrationMode === "CONVERTED"
          ? "기존 구성원과 권한은 그대로 유지됩니다."
          : "첫 구성원은 관리자 권한으로 등록됐어요. 이제 회사 정보와 입찰공고를 확인할 수 있습니다."}
      >
        {registrationResult ? <RegistrationManualSave companyId={registrationResult.companyId} draft={manualPerformance}><ButtonLink href="/bids" size="lg">입찰공고 바로 확인하기</ButtonLink></RegistrationManualSave> : <ButtonLink href="/bids" size="lg">입찰공고 바로 확인하기</ButtonLink>}
      </StatePanel>
    );
    return documentStage(registrationResult && registrationResult.registrationMode !== "CONVERTED" ? <CompanyRegistrationComplete companyId={registrationResult.companyId} companyName={proposal?.companyName ?? null} draft={manualPerformance} sessionRefreshing={registering} /> : completion);
  }

  if (phase === "processing" || phase === "uploading") {
    const scanning = ["OCR_PENDING", "OCR_PROCESSING", "OCR_RETRY_WAIT"].includes(processing?.status ?? "");
    const companyName = processing?.extractedFields?.companyName?.trim();
    const title = phase === "uploading" ? "사업자등록증명서 업로드 중..." : scanning ? "사업자등록증명서 텍스트 스캔 중..." : `${companyName ? `${companyName} ` : ""}회사 정보 확인 중...`;
    if (onCloseDocumentBox) {
      return <DocumentEntryProgress title={title} onClose={() => {
        if (phase === "processing") onCloseDocumentBox("leave");
      }} />;
    }
    return <CompanyDocumentProgress
      phase={phase === "uploading" ? "uploading" : scanning ? "scanning" : "checking"}
      companyName={companyName}
    />;
  }

  // 새 파일이 거절된 이유다. 이전 서류의 처리 상태나 재시도 안내보다 먼저 알린다.
  if (phase === "rejected") {
    if (onCloseDocumentBox) return (
      <DocumentEntryNotice title="서류를 접수하지 못했어요" onPrimary={prepareReupload} onClose={() => onCloseDocumentBox("close")}>
        파일을 확인하고 다시 올려 주세요.
      </DocumentEntryNotice>
    );
    return (
      <StatePanel title="서류를 접수하지 못했어요" description="파일을 확인하고 다시 올려 주세요.">
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button onClick={prepareReupload} size="lg" variant="secondary">재업로드</Button>
          <ButtonLink href="/auth/company/register/business-number" size="lg" variant="secondary">
            사업자번호로 미인증 등록
          </ButtonLink>
        </div>
        <ButtonLink className="mt-3" href="/bids" size="lg" variant="text_gray">회사 등록 없이 둘러보기</ButtonLink>
      </StatePanel>
    );
  }

  if (phase === "error") {
    const failureRecovery = processing
      ? resolveCompanyDocumentFailureRecovery(processing)
      : null;
    const sameFileRetryAvailable = failureRecovery === "SAME_FILE_RETRY" && recovery === null;
    const reuploadRequired = failureRecovery === "REUPLOAD" || processing === null;
    if (onCloseDocumentBox) {
      const close = () => onCloseDocumentBox("close");
      if (pendingRecoveryUi) return (
        <DocumentEntryNotice title="업로드 요청을 확인해 주세요" primaryLabel={pendingRecoveryUi.primaryLabel} onPrimary={preparePendingReplay} onClose={close}>
          {error}
        </DocumentEntryNotice>
      );
      if (recovery === "status") return (
        <DocumentEntryNotice title="처리 상태를 다시 확인해 주세요" primaryLabel="상태 다시 확인" onPrimary={retryStatus} onClose={close}>
          {error}
        </DocumentEntryNotice>
      );
      if (recovery === "upload" && file) return (
        <DocumentEntryNotice title="업로드를 마치지 못했어요" primaryLabel="업로드 이어서 하기" onPrimary={startUpload} onClose={close}>
          {error}
        </DocumentEntryNotice>
      );
      if (sameFileRetryAvailable && retryExpired) {
        return <DocumentEntryNotice title="재시도 기한이 지났어요" onPrimary={prepareReupload} onClose={close}>
          사업자등록증명서 파일을 다시 첨부해 주세요.
        </DocumentEntryNotice>;
      }
      if (sameFileRetryAvailable && processing) {
        return <DocumentEntryNotice title="확인 시스템에 일시적인 문제가 있어요" primaryLabel="같은 파일로 다시 확인" onPrimary={retryCurrent} onClose={close}>
          {failureMessage(processing)}
        </DocumentEntryNotice>;
      }
      if (!error && processing?.status === "VERIFICATION_REJECTED") {
        return <DocumentEntryNotice title={isInactiveBusiness(processing) ? "휴업하거나 폐업한 사업자예요" : "등록정보를 확인해 주세요"} onPrimary={prepareReupload} onClose={close}>
          {failureMessage(processing)}
        </DocumentEntryNotice>;
      }
      return <DocumentEntryNotice
        title={error ? "업로드를 마치지 못했어요" : "서류 정보를 불러오지 못했어요"}
        onPrimary={uploadInterrupted ? () => { chooseFile(null); setPhase("select"); } : prepareReupload}
        onClose={close}
      >
        {error ?? <>서류 확인이 어려워 정보를 불러오지 못했어요.<br />정확한 사업자등록증명서 파일을 다시 첨부해 주세요.</>}
      </DocumentEntryNotice>;
    }
    return (
      <StatePanel
        title={recovery
          ? "처리 상태를 다시 확인해 주세요"
          : sameFileRetryAvailable
            ? "확인 시스템에 일시적인 문제가 있어요"
            : isInactiveBusiness(processing) && (!error || error.endsWith(inactiveBusinessMessage))
              ? "휴업하거나 폐업한 사업자예요"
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
                <Button onClick={prepareReupload} size="lg" variant="secondary">
                  {reviewDocumentId ? "이 서류 교체하기" : "재업로드"}
                </Button>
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

  if (onCloseDocumentBox) {
    if (fileError) return <DocumentEntryNotice
      title={fileError === "type" ? "올릴 수 없는 파일 형식이에요!" : "파일 크기를 확인해주세요!"}
      onPrimary={closeFileError}
      onClose={() => onCloseDocumentBox("close")}
    >
      {fileError === "type"
        ? <>사업자등록증명서 파일을 PDF나 이미지(JPG, PNG)로&nbsp;<br />변환해서 다시 올려주세요.</>
        : <>내용이 있는 10MB 이하 파일을<br />다시 올려주세요!</>}
    </DocumentEntryNotice>;
    return <DocumentEntryPicker file={file} notice={notice} onSelect={chooseFile} onUpload={startUpload} onClose={() => onCloseDocumentBox(file ? "leave" : "close")} />;
  }

  const copy = documentUploadCopy({ myPage, attached: Boolean(file), invalid: Boolean(fileError) });
  const AttachmentStep = signup ? SignupAttachmentStep : CompanyRegistrationStep;
  return (
    <><AttachmentStep bodyHeight={620}
      back={<PendingAwareBackLink asClose={signup} onBack={file ? () => setLeaving(true) : undefined} hiddenWhenDocumentPending href="/auth/company/register" />}
      title={<span className={myPage ? "text-[#343a40]" : ""}>사업자등록증명서 한 장만 올리면<br />회사 정보와 실적까지 한 번에 채워줘요!</span>}
      actions={<Button className="h-16 w-full rounded-2xl [[data-company-entry=my]_&]:disabled:bg-grayscale-50 [[data-company-entry=my]_&]:disabled:text-grayscale-600" disabled={!file} onClick={() => void startUpload()} size="lg">{pendingRecoveryUi ? pendingRecoveryUi.primaryLabel : "정보 불러오기"}</Button>}
    >
      <div className="flex min-h-[62px] items-center gap-1 rounded-xl bg-primary-50 px-5 py-5 text-base font-semibold leading-[22px] text-primary-400">
        <Image unoptimized src="/icon/24dp/exclamation.svg" width={20} height={20} alt="" />{signup ? "최근 30일 이내에 정부24에서 발급받은 사업자등록증명서를 올려주세요." : copy.hint}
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

      <div className="mt-2 flex h-[290px] w-full flex-col rounded-2xl border border-dashed border-grayscale-200 bg-grayscale-50 p-[23px]" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); chooseFile(event.dataTransfer.files.item(0)); }}>
        {file ? <><div className="flex min-h-[74px] shrink-0 items-center gap-5 rounded-lg bg-white p-4"><span className="h-10 w-10 shrink-0 rounded-lg bg-[#bfd8fc] [[data-company-entry=my]_&]:self-start" /><div className="min-w-0 max-w-[277px] flex-1 [[data-company-entry=my]_&]:max-w-[249px]"><p className="break-words text-base font-semibold leading-[22px] text-grayscale-800">{file.name}</p><p className="text-sm font-medium leading-5 text-grayscale-600">{(file.size / 1024 / 1024).toFixed(1)}MB</p></div><button type="button" aria-label="첨부 파일 삭제" className="ml-auto size-6 shrink-0" onClick={() => { chooseFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}><CloseIcon className="size-6" /></button></div><div className="flex flex-1 translate-y-2.5 flex-col justify-center text-center"><Image unoptimized src="/icon/24dp/check_circle.svg" width={36} height={36} alt="" className="mx-auto" /><p className="mt-1 text-base font-bold leading-[22px] text-grayscale-700">서류 확인 준비 완료!<br />이제 회사 정보를 불러올게요.</p></div></> : <div className="flex h-full flex-col items-center justify-center"><p className="text-center text-base font-bold leading-[22px] text-grayscale-700">{signup ? <>파일을 여기에 드롭하거나<br />클릭하여 선택해 주세요!</> : <>파일을 여기에 끌어다 놓거나<br />{copy.select}</>}</p><p className="mt-1 text-sm font-medium leading-5 text-grayscale-600">PDF, JPG, PNG 파일만 업로드 가능 (최대 10MB)</p><button type="button" onClick={() => fileInputRef.current?.click()} className="mt-6 h-[38px] w-[92px] rounded-lg bg-primary-400 px-4 text-base font-semibold leading-[22px] text-white">파일 선택</button></div>}
      </div>
      <input
        aria-label="사업자등록증명서 파일"
        accept="application/pdf,image/jpeg,image/png"
        className="hidden"
        onChange={(event) => chooseFile(event.target.files?.item(0) ?? null)}
        ref={fileInputRef}
        type="file"
      />
      {error ? <p className="mt-3 type-body-8 text-danger" role="alert">{error}</p> : null}

      <div className={`${signup ? "mt-4" : "mt-2"} rounded-2xl bg-[#f8f9fa] p-6`}><p className="flex items-center gap-1 text-sm font-semibold leading-5 text-grayscale-700"><Image unoptimized src="/icon/24dp/important.svg" width={20} height={20} alt="" />확인해주세요!</p><ul className="mt-4 space-y-4">{[["최근에 발급받은 서류인가요?", "정보가 바뀌었다면 최신본이 필요해요!"], ["서류의 모든 면이 다 보이나요?", "귀퉁이가 잘리면 승인이 어려워요."], ["글자가 흐릿하지 않고 선명한가요?", "글자가 흐리면 확인이 어려워요."], ["가급적 스캔한 PDF 파일을 추천드려요.", "다른 확장명은 업로드가 되지않을 수 있어요!"]].map(([title, text]) => <li key={title} className="relative pl-5 before:absolute before:left-[4.667px] before:top-[4.667px] before:size-[6.667px] before:rounded-full before:bg-primary-400"><p className="text-sm font-medium leading-5 text-grayscale-700">{title}</p><p className="text-xs font-medium leading-[17px] text-grayscale-600">- {text}</p></li>)}</ul></div>
    </AttachmentStep>
    {leaving && <DocumentEntryExit onStay={() => setLeaving(false)} />}
    {fileError && <ReferenceDialog variant="notice" icon="warning" footerGap={48} titleClassName={myPage ? "text-[#343a40]!" : ""} title={fileError === "type" ? "올릴 수 없는 파일 형식이에요!" : "파일 크기를 확인해주세요!"} onClose={closeFileError} footer={<Button className="rounded-2xl!" onClick={closeFileError}>확인</Button>}>
      {fileError === "type" ? <>사업자등록증명서 파일을 PDF나 이미지(JPG, PNG)로<br />변환해서 다시 올려주세요.</> : <>내용이 있는 10MB 이하 파일을<br />다시 올려주세요!</>}
    </ReferenceDialog>}
    </>
  );
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function VerifiedDocumentResult({ accessToken, document, telephone, onBack }: {
  accessToken: string;
  document: BusinessRegistrationExtractedFields;
  telephone: string | null;
  onBack: () => void;
}) {
  const [context, setContext] = useState<CompanyMembershipApplicationContextResponse | null | "failed">();
  const [applying, setApplying] = useState(false);
  const [draft, setDraft] = useState<CompanyMembershipApplicationDraft>();

  useEffect(() => {
    if (context !== undefined) return;
    let active = true;
    void verifiedCompanyContext(accessToken, document.businessNumber)
      .then(result => { if (active) setContext(result); })
      .catch(() => { if (active) setContext("failed"); });
    return () => { active = false; };
  }, [accessToken, document.businessNumber, context]);

  if (context === undefined) return <StatePanel title="회사 정보 확인 중..." description="잠시만 기다려 주세요." loading />;
  if (context === "failed") return (
    <StatePanel title="회사 정보를 확인하지 못했어요" description="잠시 후 다시 시도해 주세요.">
      <Button onClick={() => setContext(undefined)} size="lg">다시 시도</Button>
      <Button onClick={onBack} size="lg" variant="secondary">파일 다시 선택</Button>
    </StatePanel>
  );
  if (!context) return <VerifiedCompanyFallback onBack={onBack} />;
  if (context.availability !== "AVAILABLE") return (
    <StatePanel title="지금은 소속을 신청할 수 없어요" description={availabilityMessage(context.availability)}>
      <Button onClick={onBack} size="lg" variant="secondary">파일 다시 선택</Button>
    </StatePanel>
  );
  if (applying) return <CompanyMembershipApplicationClient
    accessToken={accessToken}
    initialApplication={{
      context,
      draft,
      replaceWithStatus: true,
      onBack: selection => { setDraft(selection); setApplying(false); },
    }}
  />;
  return <BusinessNumberResult
    result={{ state: "verified", company: context.company, document, telephone }}
    busy={false}
    onBack={onBack}
    onAction={() => setApplying(true)}
  />;
}

function VerifiedCompanyFallback({ onBack }: { onBack: () => void }) {
  return (
    <StatePanel title="이미 Mate에 인증된 회사예요" description="회사 이름이나 사업자번호로 신청할 회사를 확인해 주세요.">
      <ButtonLink href="/auth/company/find" size="lg">회사 찾기</ButtonLink>
      <Button onClick={onBack} size="lg" variant="secondary">파일 다시 선택</Button>
    </StatePanel>
  );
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
      <h2 className="type-heading-7 text-grayscale-800">{title}</h2>
      <p className="mt-3 type-body-8 text-grayscale-600">{description}</p>
      {children}
    </div>
  );
}

function failureMessage(processing: CompanyDocumentProcessingResponse | null): string {
  if (!processing) return "파일을 확인한 뒤 다시 시도해 주세요.";
  if (processing.canRetry) {
    return "업로드한 파일은 그대로 두고 잠시 후 다시 확인할 수 있어요.";
  }
  if (isInactiveBusiness(processing)) return inactiveBusinessMessage;
  if (processing.status === "VERIFICATION_REJECTED") {
    return "문서에서 읽은 사업자 정보가 국세청 등록정보와 일치하지 않아요.";
  }
  return "사업자등록증명 종류, 발급일, 회사명, 사업장 주소와 글자 선명도를 확인해 주세요.";
}

function DocumentEntryFinished({ onFinish }: { onFinish: () => void }) {
  useEffect(() => { onFinish(); }, [onFinish]);
  return null;
}
