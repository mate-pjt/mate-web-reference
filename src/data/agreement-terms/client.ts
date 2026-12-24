import type { CommonResponse, RequiredAgreement } from "../auth/api-types.ts";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export type AgreementCode = "TERMS_OF_SERVICE" | "PRIVACY_POLICY";

/**
 * GET /api/v1/agreement-terms에서 현재 약관 하나를 읽는다. 로그인 없이 읽는 공개 API라 인증 정보와 쿠키를 보내지 않는다.
 * @param code 화면에 보여 줄 약관 종류
 * @returns 가입 화면과 같은 코드·버전·제목·전문. content가 null이면 전문이 아직 등록되지 않은 것이다
 * @throws 조회가 실패했거나 응답에 그 약관이 없을 때
 */
export async function getCurrentAgreementTerm(code: AgreementCode): Promise<RequiredAgreement> {
  const baseUrl = (process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? DEFAULT_API_BASE_URL).replace(/\/$/, "");
  const response = await fetch(`${baseUrl}/api/v1/agreement-terms`, { cache: "no-store", credentials: "omit", headers: { Accept: "application/json" } });
  const body = await (response.json() as Promise<CommonResponse<readonly RequiredAgreement[]>>).catch(() => undefined);
  if (!response.ok || !body?.isSuccess || !body.data) throw new Error(body?.code ?? `AGREEMENT_TERMS_HTTP_${response.status}`);
  const term = body.data.find((item) => item.code === code);
  if (!term) throw new Error("AGREEMENT_TERM_MISSING");
  return term;
}
