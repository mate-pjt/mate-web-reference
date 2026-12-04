export function companyEntryTarget(href: string, currentUrl: string): string | null {
  const current = new URL(currentUrl), target = new URL(href, current);
  const logicalPath = target.pathname.replace(/^\/preview\/live/, "");
  if (target.origin !== current.origin || current.searchParams.get("entry") !== "my" || !/^\/auth\/company(?:\/|$)/.test(logicalPath) || target.searchParams.get("entry") === "my") return null;
  target.searchParams.set("entry", "my");
  return `${target.pathname}${target.search}${target.hash}`;
}
