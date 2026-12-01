export type LiveFixtureHandler = (url: URL, init: RequestInit) => Promise<Response | null>;
export const LIVE_FIXTURE_TOKEN = "mate-preview-only-never-a-real-token";
let transport: LiveFixtureHandler | null = null;
type FixtureRequest = { method: string; path: string; status: number };
let requestLog: FixtureRequest[] = [];
const sessionLogs = new WeakMap<LiveFixtureHandler, FixtureRequest[]>();

export function installLiveFixtureTransport(handler: LiveFixtureHandler) {
  transport = handler;
  requestLog = sessionLogs.get(handler) ?? [];
  sessionLogs.set(handler, requestLog);
  return () => { if (transport === handler) transport = null; };
}

export function readLiveFixtureRequests() { return [...requestLog]; }

export function isLiveFixturePath(path: string | null | undefined) {
  return typeof path === "string" && (path === "/preview/live" || path.startsWith("/preview/live/"));
}

/** For cookie-auth and upload clients which deliberately do not use bearer recovery. */
export function previewAwareFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return typeof window !== "undefined" && isLiveFixturePath(window.location.pathname)
    ? liveFixtureFetch(input, init)
    : fetch(input, init);
}

/** Bind queued cookie mutations to the route/fixture in which the user started them. */
export function capturePreviewAwareFetch(): typeof previewAwareFetch {
  const fixture = typeof window !== "undefined" && isLiveFixturePath(window.location.pathname);
  const handler = transport;
  return (input, init) => {
    const currentFixture = typeof window !== "undefined" && isLiveFixturePath(window.location.pathname);
    if (fixture !== currentFixture || (fixture && handler !== transport)) {
      return Promise.resolve(Response.json({ isSuccess: false, code: "FIXTURE_CONTEXT_CLOSED", message: "화면이 변경되어 이전 요청을 취소했어요." }, { status: 409 }));
    }
    return fixture ? liveFixtureFetch(input, init) : fetch(input, init);
  };
}

/** A fixture request never falls through to a real server, even for unsupported endpoints. */
export async function liveFixtureFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const log = requestLog;
  const url = new URL(input instanceof Request ? input.url : String(input), "https://fixture.invalid");
  const method = init.method ?? (input instanceof Request ? input.method : "GET");
  const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));
  headers.delete("Authorization");
  headers.delete("Cookie");
  const safeInit = { ...init, method, credentials: "omit" as const, headers };
  const response = await transport?.(url, safeInit) ?? Response.json({
    isSuccess: false,
    code: "FIXTURE_NOT_IMPLEMENTED",
    message: `목 데이터가 없는 요청입니다: ${method} ${url.pathname}`,
  }, { status: 501 });
  log.push({ method, path: `${url.pathname}${url.search}`, status: response.status });
  return response;
}
