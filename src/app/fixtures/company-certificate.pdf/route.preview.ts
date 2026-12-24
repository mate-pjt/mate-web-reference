import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** 목 화면의 서류 미리보기가 여는 샘플 PDF. `public`에 두면 운영에서도 내려가므로 개발용 경로로만 준다. */
export async function GET() {
  const file = await readFile(join(process.cwd(), "src/data/reference-preview/files/company-certificate.pdf"));
  return new Response(new Uint8Array(file), { headers: { "Content-Type": "application/pdf", "Cache-Control": "no-store" } });
}
