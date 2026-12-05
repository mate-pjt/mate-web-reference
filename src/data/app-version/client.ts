import type { CommonResponse } from "../auth/api-types.ts";
import { previewAwareFetch } from "../reference-preview/live-transport.ts";

const DEFAULT_API_BASE_URL = "http://localhost:8080";
const VERSION_FORMAT = /^[0-9]{1,9}(\.[0-9]{1,9}){0,2}$/;

/** GET /api/v1/app-versions/web 응답이다. 값이 null이면 관리자가 아직 정하지 않은 것이다. */
export type WebAppVersion = {
  readonly latestVersion: string | null;
  readonly minimumVersion: string | null;
};

/** 화면이 보여 줄 안내다. blocked는 닫을 수 없는 업데이트 화면, update-available은 닫을 수 있는 띠다. */
export type WebAppVersionNotice = "blocked" | "update-available" | "none";

function segments(version: string): number[] | null {
  if (!VERSION_FORMAT.test(version)) return null;
  const parts = version.split(".").map(Number);
  while (parts.length < 3) parts.push(0);
  return parts;
}

/**
 * 버전 두 개를 마디별 숫자로 비교한다. Backend와 같은 규칙이다(1.10 > 1.9, 1.2 == 1.2.0).
 * @returns a가 낮으면 음수, 같으면 0, 높으면 양수. 둘 중 하나라도 형식이 틀리면 null
 */
export function compareVersions(a: string, b: string): number | null {
  const left = segments(a);
  const right = segments(b);
  if (!left || !right) return null;
  for (let index = 0; index < 3; index++) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

/**
 * 이 앱의 빌드 버전과 서버 값을 비교해 보여 줄 안내를 정한다.
 * 앱 버전이 없거나, 서버 값이 없거나, 형식을 읽을 수 없으면 사용자를 막지 않도록 아무것도 보여 주지 않는다.
 * @param appVersion 이 빌드의 버전(NEXT_PUBLIC_APP_VERSION)
 * @param server 서버가 알려 준 최신·최소 지원 버전
 */
export function decideWebAppVersionNotice(appVersion: string | undefined, server: WebAppVersion): WebAppVersionNotice {
  if (!appVersion) return "none";
  if (server.minimumVersion && (compareVersions(appVersion, server.minimumVersion) ?? 0) < 0) return "blocked";
  if (server.latestVersion && (compareVersions(appVersion, server.latestVersion) ?? 0) < 0) return "update-available";
  return "none";
}

function versionOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/**
 * 로그인 없이 웹 최신·최소 지원 버전을 읽는다. 실패하면 오류를 던지고 호출한 쪽이 안내를 띄우지 않는다.
 * @returns 서버가 알려 준 두 값. 문자열이 아닌 값은 미설정(null)으로 본다
 */
export async function getWebAppVersion(): Promise<WebAppVersion> {
  const baseUrl = (process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? DEFAULT_API_BASE_URL).replace(/\/$/, "");
  const response = await previewAwareFetch(`${baseUrl}/api/v1/app-versions/web`, { cache: "no-store", headers: { Accept: "application/json" } });
  const body = (await response.json()) as CommonResponse<Record<string, unknown>>;
  if (!response.ok || !body.isSuccess || !body.data) throw new Error(body.code ?? `APP_VERSION_HTTP_${response.status}`);
  return { latestVersion: versionOrNull(body.data.latestVersion), minimumVersion: versionOrNull(body.data.minimumVersion) };
}
