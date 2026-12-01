export function shouldBootstrapBrowserSession(pathname: string): boolean {
  return !(
    pathname.startsWith("/auth/callback") ||
    pathname.startsWith("/auth/signup") ||
    pathname === "/preview" || pathname.startsWith("/preview/")
  );
}
