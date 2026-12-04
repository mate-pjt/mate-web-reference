import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Local sample file only; the live backend supplies its own download ticket URL. */
export async function GET() {
  const file = await readFile(join(process.cwd(), "public/fixtures/company-certificate.pdf"));
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="company-certificate.pdf"',
      "Cache-Control": "no-store",
    },
  });
}
