import Link from "next/link";

const items = [
  { href: "/my", label: "회사 정보", available: true, section: "company" },
  { href: "/my/documents", label: "회사 서류함", available: true, section: "documents" },
  { label: "회사 활동 현황", available: false },
  { href: "/my/team", label: "함께하는 팀원", available: true, section: "team" },
  { href: "/my/company-merge", label: "회사 합치기", available: true, section: "merge" },
  { label: "나의 구독 관리", available: false },
  { label: "설정 및 관리", available: false },
  { label: "로그아웃", available: false },
] as const;

export function TeamPreviewLayout({
  children,
  current,
}: {
  readonly children: React.ReactNode;
  readonly current: "company" | "documents" | "members" | "requests" | "positions" | "merge";
}) {
  return (
    <div className="mx-auto grid w-full max-w-[1180px] grid-cols-[220px_minmax(0,1fr)] gap-16 px-6 py-12">
      <aside>
        <p className="px-4 type-caption-1 text-grayscale-500">나의 메이트</p>
        <nav aria-label="나의 메이트 메뉴" className="mt-4 space-y-1">
          {items.map((item) => {
            const activeSection =
              current === "company" || current === "documents"
                ? current
                : current === "merge"
                  ? "merge"
                  : "team";
            const selected = "section" in item && item.section === activeSection;
            const className = [
              "block rounded-lg py-3 type-body-6",
              "nested" in item && item.nested ? "pl-8 pr-4 type-body-8" : "px-4",
              selected ? "bg-grayscale-100 text-grayscale-800" : "text-grayscale-500",
              item.available && !selected ? "hover:bg-grayscale-50 hover:text-grayscale-700" : "",
            ].filter(Boolean).join(" ");
            if (item.available && "href" in item) {
              return (
                <Link aria-current={selected ? "page" : undefined} className={className} href={item.href} key={item.label}>
                  {item.label}
                </Link>
              );
            }
            return <span aria-disabled className={`${className} cursor-default`} key={item.label}>{item.label}</span>;
          })}
        </nav>
      </aside>
      <main className="min-w-0" data-team-section={current}>{children}</main>
    </div>
  );
}
