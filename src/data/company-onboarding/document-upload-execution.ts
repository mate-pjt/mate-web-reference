import type { CreateCompanyDocumentRequest, CreateCompanyDocumentResponse } from "./api-types";
import { CompanyOnboardingApiError, createCompanyDocument, createCompanyDocumentVersion } from "./client.ts";
import {
  clearCompanyDocumentBrowserState,
  loadCompanyDocumentBrowserState,
  rememberCompanyDocumentForReview,
  resolveCompanyDocumentBrowserSession,
  saveCompanyDocumentBrowserState,
  type CompanyDocumentBrowserState,
} from "./document-session.ts";
import type { CompanyDocumentUploadPlan } from "./document-upload-plan";

type SessionStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;

export class CompanyDocumentMetadataMismatchError extends Error {
  constructor() {
    super("COMPANY_DOCUMENT_METADATA_MISMATCH");
    this.name = "CompanyDocumentMetadataMismatchError";
  }
}

/** 서버가 문서 생성 요청을 확실히 거절했다. 이 오류를 던질 때는 대기 상태를 이미 풀어 두었다. */
export class CompanyDocumentRequestRejectedError extends Error {
  readonly status: number;

  constructor(status: number) {
    super("COMPANY_DOCUMENT_REQUEST_REJECTED");
    this.name = "CompanyDocumentRequestRejectedError";
    this.status = status;
  }
}

// 보낸 파일 정보 자체가 잘못됐다는 응답이다. 같은 정보로 보낸 이전 요청도 저장됐을 수 없다.
const FILE_REJECTIONS = new Set([400, 413, 415, 422]);
// 401은 요청 중 로그인이 바뀌면 서버가 저장했어도 `authenticatedFetch`가 만들어 돌려주고, 408은 처리 여부를 알 수 없다.
// 409는 이미 진행 중인 서류가 있다는 뜻이다. 셋 다 대기 상태를 유지한다.
const UNDECIDED_CLIENT_ERRORS = new Set([401, 408, 409]);

function rejectedStatus(cause: unknown, replayed: boolean): number | null {
  if (!(cause instanceof CompanyOnboardingApiError)) return null;
  const { status } = cause;
  const rejected = replayed
    ? FILE_REJECTIONS.has(status)
    : status >= 400 && status < 500 && !UNDECIDED_CLIENT_ERRORS.has(status);
  return rejected ? status : null;
}

const UPLOAD_EXTENSIONS: Readonly<Record<string, readonly string[]>> = {
  "application/pdf": ["pdf"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
};

/** 서버는 확장자와 형식이 맞는 파일만 받는다. `.jfif`처럼 확장자만 다른 JPEG은 받는 확장자로 바꿔 보낸다. */
export function companyDocumentFilename({ name, type }: Pick<File, "name" | "type">): string {
  const allowed = UPLOAD_EXTENSIONS[type];
  const [, base, extension] = /^(.+)\.([^.]*)$/.exec(name) ?? [null, name, ""];
  return !allowed || allowed.includes(extension.toLowerCase()) ? name : `${base}.${allowed[0]}`;
}

/** pending intent 저장 → 멱등 POST → resolved 승격 순서를 보장한다. 확실히 거절되면 저장 전 상태로 되돌린다. */
export async function openCompanyDocumentUploadSession({
  accessToken,
  metadata,
  onStateChange,
  plan,
  storage,
}: {
  readonly accessToken: string;
  readonly metadata: CreateCompanyDocumentRequest;
  readonly onStateChange: (state: CompanyDocumentBrowserState | null) => void;
  readonly plan: CompanyDocumentUploadPlan;
  readonly storage: SessionStorage;
}): Promise<{
  readonly created: CreateCompanyDocumentResponse;
  readonly state: CompanyDocumentBrowserState;
}> {
  if (!plan.metadataMatches) throw new CompanyDocumentMetadataMismatchError();

  const previous = loadCompanyDocumentBrowserState(storage, plan.intent.ownerAccountId);
  saveCompanyDocumentBrowserState(storage, plan.intent);
  onStateChange(plan.intent);
  let created: CreateCompanyDocumentResponse;
  try {
    created = plan.kind === "REPLACEMENT"
      ? await createCompanyDocumentVersion(accessToken, plan.idempotencyKey, plan.documentId, {
          replacesVersionId: plan.replacesVersionId,
          originalFilename: metadata.originalFilename,
          contentType: metadata.contentType,
          sizeBytes: metadata.sizeBytes,
          sha256: metadata.sha256,
        })
      : await createCompanyDocument(accessToken, plan.idempotencyKey, metadata);
  } catch (cause) {
    const status = rejectedStatus(cause, previous?.idempotencyKey === plan.idempotencyKey);
    if (status === null) throw cause;
    onStateChange(releaseCompanyDocumentRequest(storage, plan, previous));
    throw new CompanyDocumentRequestRejectedError(status);
  }
  const state = resolveCompanyDocumentBrowserSession(plan.intent, created);
  saveCompanyDocumentBrowserState(storage, state);
  onStateChange(state);
  return { created, state };
}

/** 거절된 요청의 대기 상태를 지운다. 이미 있던 서류를 바꾸던 중이면 다음에도 그 서류를 바꾸도록 남긴다. */
function releaseCompanyDocumentRequest(
  storage: SessionStorage,
  plan: CompanyDocumentUploadPlan,
  previous: CompanyDocumentBrowserState | null,
): CompanyDocumentBrowserState | null {
  if (previous?.state === "RESOLVED") {
    saveCompanyDocumentBrowserState(storage, previous);
    return previous;
  }
  if (plan.kind === "REPLACEMENT") rememberCompanyDocumentForReview(storage, plan.intent.ownerAccountId, plan.documentId);
  else clearCompanyDocumentBrowserState(storage);
  return null;
}
