import type { CompanyDocumentProcessingResponse } from "./api-types";
import type {
  CompanyDocumentBrowserState,
  PendingInitialCompanyDocumentIntent,
  PendingReplacementCompanyDocumentIntent,
} from "./document-session";

export type CompanyDocumentUploadPlan =
  | {
      readonly kind: "INITIAL";
      readonly idempotencyKey: string;
      readonly intent: PendingInitialCompanyDocumentIntent;
      readonly metadataMatches: boolean;
    }
  | {
      readonly kind: "REPLACEMENT";
      readonly documentId: string;
      readonly idempotencyKey: string;
      readonly replacesVersionId: string;
      readonly intent: PendingReplacementCompanyDocumentIntent;
      readonly metadataMatches: boolean;
    };

/** POST 전 pending intent, response-loss replay, resolved session의 replacement 결정을 한 곳에서 만든다. */
export function resolveCompanyDocumentUploadPlan({
  browserState,
  processing,
  reviewedReplacement,
  uploadInterrupted,
  ownerAccountId,
  newIdempotencyKey,
  metadataDigest,
}: {
  readonly browserState: CompanyDocumentBrowserState | null;
  readonly processing: Pick<CompanyDocumentProcessingResponse, "current" | "versionId"> | null;
  readonly reviewedReplacement?: Pick<CompanyDocumentProcessingResponse, "documentId" | "versionId"> | null;
  readonly uploadInterrupted: boolean;
  readonly ownerAccountId: number;
  readonly newIdempotencyKey: string;
  readonly metadataDigest: string;
}): CompanyDocumentUploadPlan {
  const ownedState = browserState?.ownerAccountId === ownerAccountId ? browserState : null;
  if (ownedState?.state === "PENDING") {
    return ownedState.kind === "INITIAL"
      ? initialPlan(ownerAccountId, ownedState.idempotencyKey, ownedState.metadataDigest, metadataDigest)
      : replacementPlan(
          ownerAccountId,
          ownedState.documentId,
          ownedState.replacesVersionId,
          ownedState.idempotencyKey,
          ownedState.metadataDigest,
          metadataDigest,
        );
  }
  // 업로드 기한이 지난 서류는 처음 요청을 되풀이할 수 없어 항상 새 파일로 교체한다.
  if (uploadInterrupted && ownedState?.state === "RESOLVED" && !ownedState.uploadExpired) {
    return ownedState.replacesVersionId
      ? replacementPlan(
          ownerAccountId,
          ownedState.documentId,
          ownedState.replacesVersionId,
          ownedState.idempotencyKey,
          ownedState.metadataDigest,
          metadataDigest,
        )
      : initialPlan(ownerAccountId, ownedState.idempotencyKey, ownedState.metadataDigest, metadataDigest);
  }
  // 이전 요청 복구와 달리 다른 탭에서 바뀐 판본은 사용자가 다시 확인한 대상만 교체한다.
  if (reviewedReplacement) {
    return replacementPlan(
      ownerAccountId,
      reviewedReplacement.documentId,
      reviewedReplacement.versionId,
      newIdempotencyKey,
      metadataDigest,
      metadataDigest,
    );
  }
  if (ownedState?.state !== "RESOLVED") {
    return initialPlan(ownerAccountId, newIdempotencyKey, metadataDigest, metadataDigest);
  }

  const replacesVersionId = processing?.current
    ? processing.versionId
    : ownedState.replacesVersionId ?? processing?.versionId ?? ownedState.versionId;
  return replacementPlan(
    ownerAccountId,
    ownedState.documentId,
    replacesVersionId,
    newIdempotencyKey,
    metadataDigest,
    metadataDigest,
  );
}

function initialPlan(
  ownerAccountId: number,
  idempotencyKey: string,
  expectedDigest: string,
  actualDigest: string,
): CompanyDocumentUploadPlan {
  const intent: PendingInitialCompanyDocumentIntent = {
    state: "PENDING",
    kind: "INITIAL",
    ownerAccountId,
    idempotencyKey,
    metadataDigest: expectedDigest,
  };
  return { kind: "INITIAL", idempotencyKey, intent, metadataMatches: expectedDigest === actualDigest };
}

function replacementPlan(
  ownerAccountId: number,
  documentId: string,
  replacesVersionId: string,
  idempotencyKey: string,
  expectedDigest: string,
  actualDigest: string,
): CompanyDocumentUploadPlan {
  const intent: PendingReplacementCompanyDocumentIntent = {
    state: "PENDING",
    kind: "REPLACEMENT",
    ownerAccountId,
    documentId,
    replacesVersionId,
    idempotencyKey,
    metadataDigest: expectedDigest,
  };
  return {
    kind: "REPLACEMENT",
    documentId,
    idempotencyKey,
    replacesVersionId,
    intent,
    metadataMatches: expectedDigest === actualDigest,
  };
}
