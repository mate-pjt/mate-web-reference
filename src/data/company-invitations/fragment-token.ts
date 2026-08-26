export type InvitationFragmentResult =
  | { readonly kind: "TOKEN"; readonly token: string }
  | { readonly kind: "MISSING" };

export function takeInvitationTokenFromFragment(location: Location, history: History): InvitationFragmentResult {
  const params = new URLSearchParams(location.hash.startsWith("#") ? location.hash.slice(1) : location.hash);
  const token = params.get("token")?.trim();
  history.replaceState(history.state, "", `${location.pathname}${location.search}`);
  return token ? { kind: "TOKEN", token } : { kind: "MISSING" };
}
