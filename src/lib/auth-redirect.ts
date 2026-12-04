/** Missing, duplicated or non-canonical IDs must restart login instead of selecting another attempt. */
export function readOAuthFlowId(value?: string | string[]): string | undefined {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)
    ? value
    : undefined;
}

const DEFAULT_AUTH_NEXT_PATH = "/bids";
export const COMPANY_INVITATION_HANDOFF_PATH = "/auth/company/invitations";
const LOCAL_URL_ORIGIN = "https://mate.local";
const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001f\u007f]/;

export function sanitizeLocalNextPath(value?: string): string {
  if (
    !value?.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    CONTROL_CHARACTER_PATTERN.test(value)
  ) {
    return DEFAULT_AUTH_NEXT_PATH;
  }

  try {
    const url = new URL(value, LOCAL_URL_ORIGIN);

    if (url.origin !== LOCAL_URL_ORIGIN) {
      return DEFAULT_AUTH_NEXT_PATH;
    }

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return DEFAULT_AUTH_NEXT_PATH;
  }
}

export function resolvePostAuthPath(returnTo?: string): string {
  const safePath = sanitizeLocalNextPath(returnTo);
  if (safePath === COMPANY_INVITATION_HANDOFF_PATH) return safePath;
  return safePath.startsWith("/auth") ? DEFAULT_AUTH_NEXT_PATH : safePath;
}
