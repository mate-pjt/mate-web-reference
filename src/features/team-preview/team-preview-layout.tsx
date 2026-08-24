import Link from "next/link";

import { ContractPendingNotice } from "@/features/company-onboarding/company-onboarding-shell";

const items = [
  ["/my/team", "함께하는 팀원"],
  ["/my/team/positions", "직급 관리"],
] as const;

export function TeamPreviewLayout({
  children,
  current,
}: {
  readonly children: React.ReactNode;
  readonly current: "members" | "positions";
}) {
  return (
    <div className="mx-auto w-full max-w-[1180px] px-6 py-10">
      <ContractPendingNotice>
        권한 정의와 회사 직급은 실제 Backend API를 사용합니다. 팀원 목록과 팀원 권한 저장은 API 준비 전 UX 미리보기입니다.
      </ContractPendingNotice>
      <div className="mt-8 grid grid-cols-[220px_minmax(0,1fr)] gap-12">
        <aside>
          <p className="px-3 type-caption-1 text-grayscale-500">회사 관리</p>
          <nav aria-label="회사 관리 메뉴" className="mt-3 space-y-1">
            {items.map(([href, label], index) => {
              const selected = (index === 0 && current === "members") || (index === 1 && current === "positions");
              return (
                <Link
                  aria-current={selected ? "page" : undefined}
                  className={`block rounded-lg px-4 py-3 type-body-6 ${selected ? "bg-grayscale-100 text-grayscale-800" : "text-grayscale-500 hover:bg-grayscale-50"}`}
                  href={href}
                  key={href}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        </aside>
        <main>{children}</main>
      </div>
    </div>
  );
}
