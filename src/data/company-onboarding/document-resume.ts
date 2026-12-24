import type { CompanyDocumentProcessingResponse } from "./api-types";
import { getCompanyDocumentVersions } from "../company-documents/client.ts";
import { getInProgressCompanyDocument } from "./client.ts";
import type { ResolvedCompanyDocumentSession } from "./document-session";

export type ResumedCompanyDocument = {
  readonly processing: CompanyDocumentProcessingResponse;
  readonly session: ResolvedCompanyDocumentSession;
};

/**
 * 이 탭에 기록이 없는 진행 중 서류를 서버에서 찾는다. 창을 닫거나 기기를 바꾸면 서류 번호가 사라지는데,
 * 서버는 계정마다 하나만 허용하므로 찾지 못하면 새 등록이 계속 `409`로 거절된다.
 */
export async function findInProgressCompanyDocument(
  accessToken: string,
  accountId: number,
): Promise<ResumedCompanyDocument | null> {
  const processing = await getInProgressCompanyDocument(accessToken);
  if (!processing) return null;
  // 교체하다 끊겼으면 이 판본은 아직 현재 판본이 아니다. 다시 교체할 때는 현재 판본을 보내야 한다.
  const current = processing.current
    ? null
    : (await getCompanyDocumentVersions(accessToken, processing.documentId)).find((version) => version.current);
  return {
    processing,
    session: {
      state: "RESOLVED",
      ownerAccountId: accountId,
      documentId: processing.documentId,
      versionId: processing.versionId,
      versionNumber: processing.versionNumber,
      // 서버는 업로드 URL을 다시 주지 않는다. 처음 요청을 되풀이하지 않고 항상 새 파일로 교체한다.
      uploadExpired: true,
      idempotencyKey: crypto.randomUUID(),
      replacesVersionId: current?.versionId ?? null,
      metadataDigest: "0".repeat(64),
    },
  };
}
