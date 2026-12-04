import { isLiveFixturePath } from "./live-transport.ts";

/** File viewers bypass the JSON transport, so a mock view may only read local sample files. */
export function isFixtureFileAllowed(
  href: string,
  location: { pathname: string; origin: string } | undefined = typeof window === "undefined" ? undefined : window.location,
): boolean {
  if (!location || !isLiveFixturePath(location.pathname)) return true;
  try {
    const target = new URL(href, location.origin);
    return target.origin === location.origin
      && target.pathname.startsWith("/fixtures/")
      && !target.username && !target.password;
  } catch {
    return false;
  }
}

export const fixtureFileUnavailable = "이 목 화면에는 로컬 샘플 파일만 연결할 수 있어요.";
