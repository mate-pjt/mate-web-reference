import { isLiveFixturePath } from "./live-transport.ts";

export const BID_ATTACHMENT_FIXTURE_NAME = "공고문[국지도28호선 미로~하장 도로건설공사 2차분 관급자재(순환골재)].hwpx";

/** Binary links bypass the JSON fixture transport. Keep them on the local sample route. */
export function bidAttachmentFixtureUrl(
  bidNoticeId: number,
  attachmentId: number,
  disposition: "inline" | "attachment",
  location: { pathname: string; search: string } | undefined = typeof window === "undefined" ? undefined : window.location,
): string | null {
  if (!location || !isLiveFixturePath(location.pathname)) return null;
  const query = new URLSearchParams({ disposition });
  if (new URLSearchParams(location.search).get("state")?.includes("attachment-content-error")) query.set("unavailable", "true");
  return `/fixtures/bid-attachments/${bidNoticeId}/${attachmentId}?${query}`;
}
