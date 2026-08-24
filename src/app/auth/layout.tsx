import Image from "next/image";
import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-1 items-center justify-center overflow-hidden bg-primary-100 px-4 py-24">
      <div aria-hidden className="absolute -left-32 bottom-[-260px] size-[560px] rounded-full bg-primary-200 blur-3xl" />
      <div aria-hidden className="absolute -right-40 top-[-280px] size-[560px] rounded-full bg-white blur-3xl" />

      <Link
        aria-label="Mate 홈으로 이동"
        className="absolute left-6 top-6 z-10 flex items-center gap-2 sm:left-12 sm:top-8"
        href="/"
      >
        <Image alt="" aria-hidden height={24} src="/icon/mate-brand.svg" width={32} />
        <span className="type-heading-9 text-primary">메이트</span>
      </Link>

      <Link
        aria-label="인증 화면 닫기"
        className="absolute right-6 top-6 z-10 text-3xl text-grayscale-700 sm:right-12 sm:top-8"
        href="/"
      >
        ×
      </Link>

      <div className="relative z-10 flex w-full justify-center">{children}</div>
    </div>
  );
}
