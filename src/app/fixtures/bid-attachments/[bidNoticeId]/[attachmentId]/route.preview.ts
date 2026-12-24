import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { BID_ATTACHMENT_FIXTURE_NAME } from "@/data/reference-preview/bid-attachment-fixture";

/** Synthetic local file only. Real attachment requests keep using the backend content API. */
export async function GET(request: Request, context: { params: Promise<{ bidNoticeId: string; attachmentId: string }> }) {
  const { bidNoticeId, attachmentId } = await context.params;
  if (!/^[1-9]\d*$/.test(bidNoticeId) || !["1", "2", "3"].includes(attachmentId)) return new Response("File not found", { status: 404 });
  const query = new URL(request.url).searchParams;
  const disposition = query.get("disposition") ?? "attachment";
  if (!["inline", "attachment"].includes(disposition)) return new Response("Invalid disposition", { status: 400 });
  if (query.get("unavailable") === "true") return new Response("Fixture file unavailable", { status: 503 });
  const bytes = await readFile(join(process.cwd(), "src/data/reference-preview/files/bid-notice-sample.hwpx"));
  const encodedName = encodeURIComponent(BID_ATTACHMENT_FIXTURE_NAME).replace(/['()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": "application/vnd.hancom.hwpx",
    "Content-Disposition": `${disposition}; filename="bid-notice-sample.hwpx"; filename*=UTF-8''${encodedName}`,
    "Content-Length": String(bytes.length),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
