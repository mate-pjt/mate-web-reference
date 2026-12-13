import { RightArrowIcon } from "@/components/icons";
import Link from "@/components/ui/fixture-link";

export function CompanyEditorPage({ children, preview = false }: { children: React.ReactNode; preview?: boolean }) {
  return <div className="min-h-[calc(100dvh-56px)] bg-grayscale-50 pt-[30px]">
    <nav aria-label="현재 위치" className="mx-auto mb-4 flex max-w-[800px] items-center gap-1 px-5 text-base font-medium leading-[22px] text-grayscale-600">
      <Link href={preview ? "/preview/my" : "/my"}>마이페이지</Link><RightArrowIcon className="size-4" />
      <span className="font-bold text-grayscale-700">회사 정보 관리</span>
    </nav>
    {children}
  </div>;
}
