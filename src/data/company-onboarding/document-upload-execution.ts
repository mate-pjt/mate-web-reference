import type { CreateCompanyDocumentRequest, CreateCompanyDocumentResponse } from "./api-types";
import { createCompanyDocument, createCompanyDocumentVersion } from "./client.ts";
import {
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

/** pending intent 저장 → 멱등 POST → resolved 승격 순서를 보장한다. */
export async function openCompanyDocumentUploadSession({
  accessToken,
  metadata,
  onStateChange,
  plan,
  storage,
}: {
  readonly accessToken: string;
  readonly metadata: CreateCompanyDocumentRequest;
  readonly onStateChange: (state: CompanyDocumentBrowserState) => void;
  readonly plan: CompanyDocumentUploadPlan;
  readonly storage: SessionStorage;
}): Promise<{
  readonly created: CreateCompanyDocumentResponse;
  readonly state: CompanyDocumentBrowserState;
}> {
  if (!plan.metadataMatches) throw new CompanyDocumentMetadataMismatchError();

  saveCompanyDocumentBrowserState(storage, plan.intent);
  onStateChange(plan.intent);
  const created = plan.kind === "REPLACEMENT"
    ? await createCompanyDocumentVersion(accessToken, plan.idempotencyKey, plan.documentId, {
        replacesVersionId: plan.replacesVersionId,
        originalFilename: metadata.originalFilename,
        contentType: metadata.contentType,
        sizeBytes: metadata.sizeBytes,
        sha256: metadata.sha256,
      })
    : await createCompanyDocument(accessToken, plan.idempotencyKey, metadata);
  const state = resolveCompanyDocumentBrowserSession(plan.intent, created);
  saveCompanyDocumentBrowserState(storage, state);
  onStateChange(state);
  return { created, state };
}
