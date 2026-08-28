"use client";

import Link from "next/link";

import { CompanyTeamAccess, useCompanyTeamSession } from "@/features/team-preview/company-team-access";

const items = [
  { href: "/my", label: "회사 정보", permission: "COMPANY_INFORMATION_VIEW", section: "company" },
  { href: "/my/documents", label: "회사 서류함", permission: "COMPANY_VERIFICATION_DOCUMENT_MANAGE", section: "documents" },
  { href: "/my/team", label: "함께하는 팀원", permission: "COMPANY_MEMBER_LIST_VIEW", section: "team" },
  {
    href: "/my/company-merge",
    label: "회사 합치기",
    anyPermission: ["COMPANY_MERGE_REQUEST", "COMPANY_MERGE_REVIEW", "COMPANY_APPEAL_SUBMIT"],
    section: "merge",
  },
] as const;

export function TeamPreviewLayout({
  children,
  current,
  returnTo,
}: {
  readonly children: React.ReactNode;
  readonly current: "company" | "documents" | "members" | "requests" | "positions" | "merge";
  readonly returnTo?: string;
}) {
  const authenticationReturnTo = returnTo ?? (current === "company" ? "/my" : current === "documents" ? "/my/documents" : current === "merge" ? "/my/company-merge" : "/my/team");
  return (
    <CompanyTeamAccess returnTo={authenticationReturnTo}>
      <TeamPreviewContent current={current}>{children}</TeamPreviewContent>
    </CompanyTeamAccess>
  );
}

function TeamPreviewContent({
  children,
  current,
}: {
  readonly children: React.ReactNode;
  readonly current: "company" | "documents" | "members" | "requests" | "positions" | "merge";
}) {
  const { hasPermission } = useCompanyTeamSession();
  const visibleItems = items.filter((item) =>
    "permission" in item
      ? hasPermission(item.permission)
      : item.anyPermission.some(hasPermission),
  );

  return (
    <div className="mx-auto grid w-full max-w-[1180px] grid-cols-[220px_minmax(0,1fr)] gap-16 px-6 py-12">
      <aside>
        <p className="px-4 type-caption-1 text-grayscale-500">나의 메이트</p>
        <nav aria-label="나의 메이트 메뉴" className="mt-4 space-y-1">
          {visibleItems.map((item) => {
            const activeSection =
              current === "company" || current === "documents"
                ? current
                : current === "merge"
                  ? "merge"
                  : "team";
            const selected = "section" in item && item.section === activeSection;
            const className = [
              "block rounded-lg py-3 type-body-6",
              "px-4",
              selected ? "bg-grayscale-100 text-grayscale-800" : "text-grayscale-500",
              !selected ? "hover:bg-grayscale-50 hover:text-grayscale-700" : "",
            ].filter(Boolean).join(" ");
            return (
              <Link aria-current={selected ? "page" : undefined} className={className} href={item.href} key={item.label}>
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <main className="min-w-0" data-team-section={current}>{children}</main>
    </div>
  );
}
